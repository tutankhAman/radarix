import { z } from "zod";
import { type Progress, readLive } from "../lib/live";

const row = z.looseObject({
  key: z.string(),
  canonicalId: z.string(),
  sourceId: z.string().nullable(),
  title: z.string().nullable(),
  organizer: z.string().nullable(),
  sourceUrl: z.string().nullable(),
  deadline: z.string().nullable(),
  eligibility: z.string().nullable(),
  action: z.enum(["shortlisted", "held", "excluded", "merged"]),
  fitScore: z.number().nullable(),
  whyItFits: z.string().nullable(),
  reason: z.string().optional(),
  question: z.string().optional(),
  contributions: z
    .array(
      z.object({ reason: z.string(), points: z.number(), rule: z.string() }),
    )
    .optional(),
  evidence: z.array(
    z.object({
      key: z.string(),
      sourceId: z.string().nullable(),
      field: z.string(),
      observed: z.string().nullable(),
    }),
  ),
});
const snapshot = z.looseObject({
  runId: z.uuid(),
  requestId: z.uuid(),
  parentRunId: z.uuid().nullable(),
  caseId: z.string(),
  profileId: z.string(),
  referenceTime: z.iso.datetime({ offset: true }),
  archiveStatus: z.enum(["saved", "unsaved"]),
  status: z.enum(["complete", "partial", "unavailable"]),
  inputCount: z.int().nonnegative(),
  distinctCount: z.int().nonnegative(),
  shortlist: z.array(row),
  reviewQueue: z.array(row),
  omissions: z.array(row),
  records: z.array(row),
  digest: z.string().nullable(),
  feedErrors: z.array(
    z.object({
      feed: z.enum(["A", "B"]),
      kind: z.string(),
      retries: z.number(),
      message: z.string(),
    }),
  ),
});
const envelope = z.object({
  result: snapshot,
  retryToken: z.string().optional(),
});
export type Run = z.infer<typeof snapshot>;
export type Item = z.infer<typeof row>;
export type Reply = z.infer<typeof envelope>;

export class Problem extends Error {}
export class AccessDenied extends Problem {}
export function session() {
  const key = "sprout.demo.session";
  const saved = z.uuid().safeParse(sessionStorage.getItem(key));
  if (saved.success) return saved.data;
  const id = crypto.randomUUID();
  sessionStorage.setItem(key, id);
  return id;
}

type Task =
  | { kind: "start"; caseId: string; requestId: string }
  | { kind: "load"; runId: string }
  | { kind: "retry"; requestId: string; retryToken: string }
  | {
      kind: "review";
      key: string;
      parentRunId: string;
      requestId: string;
      value: string;
      evidence: string;
    };

function endpoint(task: Task) {
  switch (task.kind) {
    case "load":
      return { path: `runs/${task.runId}`, method: "GET", body: null };
    case "retry":
      return {
        path: `archive/${task.requestId}`,
        method: "PUT",
        body: { retryToken: task.retryToken },
      };
    case "start":
      return {
        path: "runs",
        method: "POST",
        body: { caseId: task.caseId, requestId: task.requestId },
      };
    case "review":
      return {
        path: `reviews/${encodeURIComponent(task.key)}`,
        method: "POST",
        body: {
          requestId: task.requestId,
          parentRunId: task.parentRunId,
          revision: 0,
          field: "eligibility",
          value: task.value,
          evidence: task.evidence,
        },
      };
  }
}
export async function call(task: Task, report?: (state: Progress) => void) {
  const { path, method, body } = endpoint(task);
  const response = await fetch(`/api/${path}`, {
    method,
    headers: {
      Accept:
        task.kind === "start" && report
          ? "application/x-ndjson"
          : "application/json",
      "X-Sprout-Access": "demo",
      "X-Sprout-Session": session(),
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : null,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(45000),
  });
  if (response.status === 401 || response.status === 403)
    throw new AccessDenied("Access denied. Demo access is unavailable.");
  if (response.status === 409 && task.kind === "review")
    throw new Problem(
      "This record changed while you were reviewing it. Check History for the latest revision.",
    );
  if (response.status === 429)
    throw new Problem("Too many requests. Wait a minute before trying again.");
  if (!response.ok)
    throw new Problem(
      task.kind === "retry"
        ? "Save failed. Retry the save without starting a new run."
        : task.kind === "load"
          ? "This run is unavailable in this session."
          : "The workflow couldn’t confirm this request. Check History before starting another run.",
    );
  const streamed =
    response.headers.get("content-type")?.split(";")[0] ===
    "application/x-ndjson";
  const parsed = envelope.safeParse(
    streamed && report && response.body && task.kind === "start"
      ? await readLive(response.body, task.requestId, report)
      : await response.json(),
  );
  if (!parsed.success) throw new Problem("We couldn’t verify this result.");
  const run = parsed.data.result;
  if (
    (task.kind === "load"
      ? run.runId !== task.runId
      : run.requestId !== task.requestId) ||
    (task.kind === "start" && run.caseId !== task.caseId) ||
    (task.kind === "review" && run.parentRunId !== task.parentRunId)
  )
    throw new Problem("The response belongs to a different request.");
  if (
    task.kind === "start" &&
    run.caseId === "multiple-match" &&
    typeof location !== "undefined" &&
    location.pathname === "/"
  )
    recordCampus(run);
  return parsed.data;
}

const entry = snapshot
  .pick({
    runId: true,
    parentRunId: true,
    caseId: true,
    status: true,
    profileId: true,
  })
  .strip()
  .extend({ count: z.number(), opened: z.number() });
export type Entry = z.infer<typeof entry>;
export function list() {
  try {
    return z
      .array(entry)
      .parse(JSON.parse(sessionStorage.getItem("sprout.demo.runs") ?? "[]"));
  } catch {
    return [];
  }
}
export function remember(run: Run, previous: Entry[]) {
  const note = entry.parse({
    ...run,
    count: run.shortlist.length,
    opened: Date.now(),
  });
  const saved = [note, ...previous.filter((e) => e.runId !== run.runId)].slice(
    0,
    40,
  );
  sessionStorage.setItem("sprout.demo.runs", JSON.stringify(saved));
  return saved;
}

const campusHistory = z
  .array(z.object({ run: snapshot, opened: z.number() }))
  .max(5);
const dashboardKey = "radarix.dashboard.v1";
export function recentCampus() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(dashboardKey) ?? "null");
    if (!raw || raw.session !== sessionStorage.getItem("sprout.demo.session"))
      return [];
    return campusHistory.parse(raw.history);
  } catch {
    return [];
  }
}
function recordCampus(run: Run) {
  try {
    const history = recentCampus();
    if (history.some((entry) => entry.run.runId === run.runId)) return;
    const opened = Date.now();
    sessionStorage.setItem(
      dashboardKey,
      JSON.stringify({
        session: session(),
        history: [{ run, opened }, ...history.slice(0, 4)],
      }),
    );
    if (run.archiveStatus === "saved") remember(run, list());
  } catch {
    /* A blocked or full tab store must not invalidate an executed run. */
  }
}
