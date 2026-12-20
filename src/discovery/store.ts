import type { D1Database } from "@cloudflare/workers-types";
import {
  type Batch,
  completeCoverage,
  type Discovery,
  type Scope,
  type Source,
} from "./contracts";
import { extract } from "./extract";
import { fetchSource } from "./providers";

const refreshMargin = 40000;
export const hour = 3600000;
export function freshness(batch: Batch) {
  return Math.min(
    Date.parse(batch.checkedAt) + hour,
    ...batch.listings.flatMap((l) =>
      l.expiresAt ? [Date.parse(l.expiresAt)] : [],
    ),
  );
}
function unavailable(source: Source, status: "stale" | "failed"): Batch {
  return {
    source,
    status,
    checkedAt: new Date().toISOString(),
    truncated: false,
    rejected: 0,
    retryAfter: null,
    listings: [],
  };
}
export async function load(
  db: D1Database,
  source: Source,
  scope: Scope,
  signal: AbortSignal,
): Promise<Batch> {
  const lease = crypto.randomUUID(),
    now = Date.now();
  const claim = await db
    .prepare(`INSERT INTO discovery_sources(source,scope,lease,until_ms) VALUES(?,?,?,?)
ON CONFLICT(source,scope) DO UPDATE SET lease=excluded.lease,until_ms=excluded.until_ms,batch=NULL
WHERE discovery_sources.until_ms<=? OR (
  json_type(discovery_sources.batch,'$.listings[0]')='object'
  AND json_extract(discovery_sources.batch,'$.extractor') IS NOT 2
  AND json_extract(discovery_sources.batch,'$.retryAfter') IS NULL
  AND json_extract(discovery_sources.batch,'$.internshipFailure') IS NULL
)`)
    .bind(source, scope, lease, now + 12000, now)
    .run();
  if (!claim.meta.changes) {
    for (let i = 0; i < 16; i++) {
      signal.throwIfAborted();
      const stored = await db
        .prepare(
          "SELECT batch,until_ms FROM discovery_sources WHERE source=? AND scope=?",
        )
        .bind(source, scope)
        .first<{ batch: string | null; until_ms: number }>();
      if (stored?.batch) {
        const { extractor, ...batch }: Batch & { extractor?: number } =
          JSON.parse(stored.batch);
        if (
          stored.until_ms <= Date.now() ||
          freshness(batch) <= Date.now() + refreshMargin
        )
          return unavailable(source, "stale");
        // A legacy batch under backoff cannot be refreshed yet.
        if (extractor !== 2) {
          for (const row of batch.listings) {
            row.details = extract(null).details;
            row.cohorts = null;
            row.deadline = null;
          }
        }
        return batch;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return unavailable(source, "failed");
  }
  // The shared refresh has its own deadline. A disconnected caller must not cache a provider outage.
  const batch = await fetchSource(
    source,
    scope,
    AbortSignal.timeout(8000),
  ).catch(() => unavailable(source, "failed"));
  batch.listings = batch.listings.filter((row) => {
    if (
      !row.expiresAt ||
      Date.parse(row.expiresAt) > Date.now() + refreshMargin
    )
      return true;
    if (Date.parse(row.expiresAt) > Date.now()) {
      batch.expiring = (batch.expiring ?? 0) + 1;
      return false;
    }
    batch.expired = (batch.expired ?? 0) + 1;
    return false;
  });
  if (batch.status === "ok" && !batch.listings.length) batch.status = "empty";
  const delay =
    Math.min(batch.retryAfter ?? 0, Number.MAX_SAFE_INTEGER / 2000) * 1000;
  const ttl = completeCoverage(batch)
    ? freshness(batch) - refreshMargin
    : Date.now() + 60000;
  const until = Math.max(ttl, Date.now() + delay);
  await db
    .prepare(
      "UPDATE discovery_sources SET batch=?,until_ms=? WHERE source=? AND scope=? AND lease=?",
    )
    .bind(
      JSON.stringify({ ...batch, extractor: 2 }),
      until,
      source,
      scope,
      lease,
    )
    .run();
  return batch;
}
type Stored = { fingerprint: string; until_ms: number; result: string | null };
export class Runs {
  constructor(
    private db: D1Database,
    private owner: string,
  ) {}
  async read(id: string, fingerprint?: string): Promise<Discovery | number> {
    const row = await this.db
      .prepare(
        "SELECT fingerprint,until_ms,result FROM discovery_runs WHERE owner=? AND request_id=?",
      )
      .bind(this.owner, id)
      .first<Stored>();
    if (!row) return 404;
    if (fingerprint && row.fingerprint !== fingerprint) return 409;
    if (row.until_ms <= Date.now()) return 410;
    return row.result ? JSON.parse(row.result) : 409;
  }
  async claim(id: string, fingerprint: string) {
    const now = Date.now();
    const results = await this.db.batch([
      this.db
        .prepare(
          "UPDATE discovery_runs SET result=NULL WHERE until_ms<=? AND result IS NOT NULL",
        )
        .bind(now),
      this.db
        .prepare("DELETE FROM discovery_runs WHERE created_ms<?")
        .bind(now - 24 * hour),
      this.db
        .prepare(
          "INSERT OR IGNORE INTO discovery_runs(owner,request_id,fingerprint,created_ms,until_ms) VALUES(?,?,?,?,?)",
        )
        .bind(this.owner, id, fingerprint, now, now + 60000),
    ]);
    return Boolean(results[2]?.meta.changes);
  }
  async finish(id: string, result?: Discovery) {
    await this.db
      .prepare(
        "UPDATE discovery_runs SET result=?,until_ms=? WHERE owner=? AND request_id=?",
      )
      .bind(
        result ? JSON.stringify(result) : null,
        result ? Date.parse(result.validUntil) : 0,
        this.owner,
        id,
      )
      .run();
  }
}
