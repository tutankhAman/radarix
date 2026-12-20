import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import { scenarios } from "../../../contracts/feed";
import { type Review, type Snapshot, Store } from "../../../db/store";
import { isDemo, reserveDemo } from "../demo";
import type { Bindings } from "../runs";
import { liveResponse } from "./live";
import { type Pending, seal, unseal } from "./retry";
import { schedule } from "./schedule";
import { validateRun } from "./validate";
export type RadarEnv = Bindings & {
  DB?: D1Database;
  RADAR_API_KEY?: string;
  ARCHIVE_SECRET?: string;
  SCHEDULE_TOKEN?: string;
};
const uuid = z.uuid();
const launch = z.strictObject({ requestId: uuid, caseId: z.enum(scenarios) });
const amendment = z.strictObject({
  requestId: uuid,
  parentRunId: uuid,
  revision: z.literal(0),
  field: z.literal("eligibility"),
  value: z.enum(["2027", "2028"]),
  evidence: z.string().trim().min(8).max(500),
});
const retry = z.strictObject({ retryToken: z.string().min(32).max(200000) });
function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "cache-control": "no-store" },
  });
}
function fail(status: number, error = "Unable to process this request.") {
  return json({ error }, status);
}
function timedResult(result: Snapshot, start: number) {
  const response = json({ result });
  response.headers.set(
    "Server-Timing",
    `archive;dur=${performance.now() - start}`,
  );
  return response;
}
async function save(
  store: Store,
  secret: string,
  owner: string,
  pending: Pending,
) {
  const { snapshot, fingerprint, review } = pending;
  try {
    const start = performance.now();
    return timedResult(
      await store.save(
        owner,
        snapshot.requestId,
        fingerprint,
        snapshot,
        review,
      ),
      start,
    );
  } catch (error) {
    if (error instanceof Error && error.message === "conflict")
      return fail(409);
    return json(
      {
        result: { ...snapshot, archiveStatus: "unsaved" },
        retryToken: await seal(secret, owner, pending),
      },
      owner === "morning" ? 503 : 200,
    );
  }
}
async function invoke(key: string, caseId: string, stream: boolean) {
  const response = await fetch("https://cloud.xpectrum.dev/v1/runs", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(25000),
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      user: "sprout-radar",
      variables: { caseId },
      stream,
    }),
  });
  if (!response.ok) throw Error("Workflow unavailable");
  return response;
}
async function handle(req: Request, env: RadarEnv, path: string) {
  const { PROBE_TOKEN, RADAR_API_KEY, DB, ARCHIVE_SECRET, LIMIT } = env;
  if (
    !PROBE_TOKEN ||
    PROBE_TOKEN.length < 32 ||
    !DB ||
    !RADAR_API_KEY ||
    !ARCHIVE_SECRET ||
    ARCHIVE_SECRET.length < 32 ||
    !LIMIT
  )
    return fail(503);
  const morning = path === "/api/archive/morning";
  const session = uuid.safeParse(req.headers.get("x-sprout-session"));
  const auth = req.headers.get("authorization");
  const demo = !morning && isDemo(req, env);
  let owner: string;
  if (morning) {
    if (
      !env.SCHEDULE_TOKEN ||
      env.SCHEDULE_TOKEN.length < 32 ||
      auth !== `Bearer ${env.SCHEDULE_TOKEN}`
    )
      return fail(401);
    owner = "morning";
  } else {
    if (!session.success || (!demo && auth !== `Bearer ${PROBE_TOKEN}`))
      return fail(401);
    owner = demo ? `demo:${session.data}` : session.data;
  }
  const store = new Store(DB);
  const [, , resource, item] = path.split("/");
  if (path.split("/").length > 4) return fail(404);
  if (
    resource === "runs" &&
    req.method === "GET" &&
    uuid.safeParse(item).success &&
    item
  ) {
    const start = performance.now();
    const result = await store.get(owner, item);
    return result ? timedResult(result, start) : fail(404);
  }
  const length = Number(req.headers.get("content-length"));
  if (
    !Number.isSafeInteger(length) ||
    length <= 0 ||
    length > (resource === "archive" ? 201000 : 4096) ||
    req.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return fail(400);
  const body: unknown = await req.json().catch(() => null);
  if (resource === "archive" && req.method === "PUT" && item) {
    const recovery = morning
      ? retry.extend({ requestId: uuid }).safeParse(body)
      : null;
    const id = recovery?.success ? recovery.data.requestId : item;
    if (uuid.safeParse(id).success) {
      const input = recovery?.success ? recovery : retry.safeParse(body);
      if (!input.success) return fail(400);
      const pending = await unseal(
        ARCHIVE_SECRET,
        owner,
        id,
        input.data.retryToken,
      ).catch(() => null);
      if (!pending) return fail(400);
      return save(store, ARCHIVE_SECRET, owner, pending);
    }
  }
  if (req.method !== (morning ? "PUT" : "POST")) return fail(405);
  let review: Review | undefined;
  let requestId: string, caseId: string;
  let slot: Awaited<ReturnType<typeof schedule>> = null;
  if (morning) {
    slot = await schedule(body);
    if (!slot) return fail(400);
    ({ caseId, requestId } = slot);
  } else if (resource === "reviews" && item) {
    const input = amendment.safeParse(body);
    if (!input.success) return fail(400);
    const { requestId: id, ...fields } = input.data;
    requestId = id;
    if (item !== "B%3AB-202" && item !== "B:B-202") return fail(404);
    const original = await store.get(owner, fields.parentRunId);
    if (
      original?.caseId !== "morning-five" ||
      !original.reviewQueue.some((r) => r.key === "B:B-202")
    )
      return fail(404);
    review = { ...fields, itemId: "B:B-202", actor: owner };
    caseId = `review-${fields.value}`;
  } else if (path === "/api/runs") {
    const input = launch.safeParse(body);
    if (!input.success) return fail(400);
    ({ caseId, requestId } = input.data);
  } else return fail(404);
  const fingerprint =
    slot?.fingerprint ?? JSON.stringify([caseId, review ?? null]);
  const state = await store.reserve(owner, requestId, fingerprint, review);
  if (typeof state !== "string") return json({ result: state });
  if (state !== "new") return fail(409);
  let snapshot: Snapshot;
  try {
    if (
      !(await LIMIT.limit({ key: morning ? "morning" : "radar" })).success ||
      (demo && !(await reserveDemo(DB, "radar")))
    ) {
      await store.release(owner, requestId);
      return fail(429);
    }
    const stream =
      path === "/api/runs" &&
      req.headers.get("accept")?.toLowerCase() === "application/x-ndjson";
    const response = await invoke(RADAR_API_KEY, caseId, stream);
    if (stream) {
      if (
        !response.body ||
        response.headers
          .get("content-type")
          ?.split(";")[0]
          ?.trim()
          .toLowerCase() !== "text/event-stream"
      )
        throw Error("Expected event stream");
      return liveResponse(response.body, requestId, caseId, (snapshot) =>
        save(store, ARCHIVE_SECRET, owner, { snapshot, fingerprint }),
      );
    }
    const result = validateRun(await response.json(), caseId);
    if (review) {
      const amendment = review;
      const row = result.records.find(
        (record) => record.key === amendment.itemId,
      );
      if (
        !row ||
        row.eligibility !== amendment.value ||
        (row.action !== "shortlisted" && row.action !== "excluded")
      )
        throw Error("Amendment not evaluated");
    }
    snapshot = {
      ...result,
      ...(slot ? { scheduledFor: slot.scheduledFor } : {}),
      requestId,
      parentRunId: review?.parentRunId ?? null,
    };
  } catch {
    await store.release(owner, requestId);
    return fail(502, "Workflow unavailable. Try again.");
  }
  return save(store, ARCHIVE_SECRET, owner, { snapshot, fingerprint, review });
}
export async function radar(req: Request, env: RadarEnv, path: string) {
  try {
    return await handle(req, env, path);
  } catch {
    return fail(503, "Archive unavailable. Try again.");
  }
}
