import { z } from "zod";
import { isDemo } from "../routes/api/demo";
import type { RadarEnv } from "../routes/api/radar";
import {
  type Coverage,
  cohorts,
  completeCoverage,
  type Discovery,
  type Listing,
  sources,
} from "./contracts";
import { type FitEnv, fitRequest } from "./fit/api";
import { enabled, redeem } from "./fit/ledger";
import { evaluate } from "./graph";
import { freshness, load, previousLinks, Runs } from "./store";

function cutoff(row: Listing) {
  if (row.details?.closing === "date" && row.details.date)
    return Date.parse(row.details.date) + 36 * 3600000;
  return row.deadline ? Date.parse(row.deadline) : 0;
}
// This only selects the sample. Xpectrum still decides eligibility and rank.
function sample(listings: Listing[], take: number, year: number, now: number) {
  if (listings.length <= take) return listings;
  return listings
    .map((row) => {
      const details = row.details;
      const reliable =
        details?.state === "read" &&
        !details.conflict &&
        details.closing !== "conflict";
      const cohort = reliable && (details.open || row.cohorts?.includes(year));
      const end = reliable ? cutoff(row) : 0;
      const blocked =
        row.region === "no" ||
        (reliable && !!row.cohorts?.length && !cohort) ||
        (end !== 0 && end <= now);
      return {
        row,
        blocked,
        region: row.region === "yes",
        cohort: !!cohort,
        upcoming: end > now,
        internship: row.role === "internship",
      };
    })
    .sort(
      (a, b) =>
        Number(a.blocked) - Number(b.blocked) ||
        Number(b.region) - Number(a.region) ||
        Number(b.cohort) - Number(a.cohort) ||
        Number(b.upcoming) - Number(a.upcoming) ||
        Number(b.internship) - Number(a.internship),
    )
    .slice(0, take)
    .map(({ row }) => row);
}
const launch = z.strictObject({
  requestId: z.uuid(),
  profileId: z.enum(cohorts),
  scope: z.enum(["india", "worldwide"]),
  snapshotId: z.uuid().optional(),
});
function reply(data: Discovery | number) {
  return Response.json(
    typeof data === "number"
      ? { error: "Discovery unavailable" }
      : { result: data },
    {
      status: typeof data === "number" ? data : 200,
      headers: { "cache-control": "no-store" },
    },
  );
}
type Env = RadarEnv &
  FitEnv & {
    DISCOVERY_API_KEY?: string;
    DISCOVERY_DISABLED?: string;
  };
export async function discovery(req: Request, env: Env, path: string) {
  try {
    const { DB, PROBE_TOKEN, DISCOVERY_API_KEY, LIMIT } = env;
    if (!DB || !PROBE_TOKEN || PROBE_TOKEN.length < 32 || !LIMIT)
      return reply(503);
    if (path === "/api/discovery/muse") {
      if (
        !env.MODEL_API_KEY ||
        env.DISCOVERY_DISABLED === "true" ||
        !enabled(env.FIT_GRANT)
      )
        return reply(503);
      return await redeem(req, DB, env.MODEL_API_KEY);
    }
    const demo = isDemo(req, env);
    const owner = z.uuid().safeParse(req.headers.get("x-sprout-session"));
    if (
      !owner.success ||
      (!demo && req.headers.get("authorization") !== `Bearer ${PROBE_TOKEN}`)
    )
      return reply(401);
    const runs = new Runs(DB, demo ? `demo:${owner.data}` : owner.data);
    if (path.startsWith("/api/discovery/fit/")) {
      if (env.DISCOVERY_DISABLED === "true") return reply(503);
      const id = z.uuid().safeParse(path.slice("/api/discovery/fit/".length));
      if (!id.success) return reply(404);
      const saved = await runs.read(id.data);
      if (typeof saved === "number") return reply(saved);
      return await fitRequest(
        req,
        DB,
        env,
        saved,
        async () => (await LIMIT.limit({ key: "fit" })).success,
      );
    }
    const base = "/api/discovery/runs";
    if (path !== base) {
      const id = path.slice(base.length + 1);
      if (!path.startsWith(`${base}/`) || !z.uuid().safeParse(id).success)
        return reply(404);
      return req.method === "GET" ? reply(await runs.read(id)) : reply(405);
    }
    if (req.method !== "POST") return reply(405);
    if (env.DISCOVERY_DISABLED === "true" || !DISCOVERY_API_KEY)
      return reply(503);
    const size = Number(req.headers.get("content-length"));
    if (
      !Number.isSafeInteger(size) ||
      size < 1 ||
      size > 1024 ||
      req.headers.get("content-type")?.split(";")[0] !== "application/json"
    )
      return reply(400);
    const parsed = launch.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return reply(400);
    const { requestId, scope, profileId, snapshotId } = parsed.data;
    const fingerprint = JSON.stringify(parsed.data);
    const prior = await runs.read(requestId, fingerprint);
    if (prior !== 404) return reply(prior);
    let rows: Listing[], coverage: Coverage[], until: number, now: number;
    let snapshot: Discovery | undefined;
    if (snapshotId) {
      const parent = await runs.read(snapshotId);
      if (typeof parent === "number") return reply(parent);
      if (parent.scope !== scope) return reply(409);
      if (
        parent.profileId === profileId ||
        !parent.leads.some((row) => row.cohorts?.length)
      )
        return reply(409);
      if (Date.parse(parent.validUntil) - Date.now() < 30000) return reply(410);
      snapshot = parent;
    }
    if (!(await LIMIT.limit({ key: "discovery" })).success) return reply(429);
    if (!(await runs.claim(requestId, fingerprint)))
      return reply(await runs.read(requestId, fingerprint));
    try {
      req.signal.throwIfAborted();
      if (snapshot) {
        rows = snapshot.leads;
        coverage = snapshot.coverage;
        until = Date.parse(snapshot.validUntil);
        now = Date.parse(snapshot.observedAt);
      } else {
        const loaded = await Promise.allSettled(
          sources.map((source) => load(DB, source, scope, req.signal)),
        );
        const batches = loaded.map((outcome) => {
          if (outcome.status === "rejected") throw outcome.reason;
          return outcome.value;
        });
        now = Date.now();
        let deferred = 0;
        for (const batch of batches) {
          batch.listings = batch.listings.filter((row) => {
            const left = cutoff(row) - now;
            if (left <= 0 || left > 40000) return true;
            batch.expiring = (batch.expiring ?? 0) + 1;
            deferred++;
            return false;
          });
        }
        if (deferred && !batches.some((batch) => batch.listings.length)) {
          await runs.finish(requestId);
          return reply(410);
        }
        rows = [];
        // Allocate one slot per active board per round.
        const year = Number(profileId.slice(-4));
        let remaining = 80;
        const allocations = batches.map((batch) => ({ batch, take: 0 }));
        while (remaining > 0) {
          const active = allocations.filter(
            ({ batch, take }) => take < batch.listings.length,
          );
          if (!active.length) break;
          for (const board of active) {
            board.take++;
            if (--remaining === 0) break;
          }
        }
        coverage = allocations.map(({ batch, take }) => {
          const { listings, ...meta } = batch;
          rows.push(...sample(listings, take, year, now));
          return { ...meta, omitted: listings.length - take };
        });
        until = Math.min(
          ...batches.map((b) =>
            completeCoverage(b)
              ? freshness(b)
              : Math.min(
                  freshness(b),
                  now +
                    (b.status === "stale" && (b.retryAfter ?? 0) >= 600
                      ? 600000
                      : 60000),
                ),
          ),
          ...rows.flatMap((row) => {
            const end = cutoff(row);
            return end > now ? [end] : [];
          }),
        );
      }
      if (until <= Date.now()) throw Error("Expired");
      req.signal.throwIfAborted();
      const decision = await evaluate(
        DISCOVERY_API_KEY,
        rows,
        coverage,
        profileId,
        now,
        snapshot?.policyVersion === "discovery-v1",
      );
      if (until <= Date.now()) throw Error("Expired");
      const previous = snapshot
        ? snapshot.previous
        : coverage.some((c) => c.source === "himalayas" && c.status === "stale")
          ? await previousLinks(DB, scope, until).catch(() => undefined)
          : undefined;
      const result = {
        previous,
        ...decision,
        requestId,
        profileId,
        scope,
        coverage,
        observedAt: new Date(now).toISOString(),
        validUntil: new Date(until).toISOString(),
      };
      await runs.finish(requestId, result);
      return reply(result);
    } catch {
      await runs.finish(requestId);
      return reply(502);
    }
  } catch {
    return reply(503);
  }
}
