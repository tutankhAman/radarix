import type { D1Database } from "@cloudflare/workers-types";
import { type Batch, completeCoverage, type Scope, sources } from "./contracts";
import { fetchSource } from "./providers";
import { boards, type Employer } from "./providers/boards";
import { inScope } from "./providers/employers";

const roster = sources.flatMap((source) =>
  source === "jobicy" || source === "himalayas"
    ? []
    : Object.keys(boards[source]).map((tenant) => ({
        source,
        tenant,
        key: `board:${source}:${tenant}`,
      })),
);
const slices = 10;
const hour = 3600000;
// Allow an hour of overlap while the next rotation replaces the oldest slice.
export const boardLifetime = (slices + 1) * hour;

// One shared India snapshot contains the worldwide subset. No profile or workflow key is needed.
export async function refreshBoards(db: D1Database, scheduledTime: number) {
  const slot = Math.floor(scheduledTime / hour) % slices;
  const due = roster.filter((_, index) => index % slices === slot);
  const now = Date.now();
  const recent = await db
    .prepare(`SELECT source FROM discovery_sources
 WHERE source GLOB 'board:*' AND scope='india' AND until_ms>?
 AND (json_extract(batch,'$.retryAfter') IS NOT NULL OR until_ms>?)`)
    .bind(now, now + 2 * hour)
    .all<{ source: string }>();
  const skip = new Set(recent.results.map((r) => r.source));
  const queue = due.filter((b) => !skip.has(b.key));
  // Keep simultaneous connections and decoded response bodies bounded.
  for (let i = 0; i < queue.length; i += 3) {
    const writes = await Promise.all(
      queue.slice(i, i + 3).map(async ({ source, tenant, key }) => {
        const batch = await fetchSource(
          source,
          "india",
          AbortSignal.timeout(8000),
          tenant,
        );
        const start = Date.parse(batch.checkedAt);
        const delay =
          Math.min(batch.retryAfter ?? 0, Number.MAX_SAFE_INTEGER / 2000) *
          1000;
        return db
          .prepare(`INSERT INTO discovery_sources(source,scope,lease,until_ms,batch)
    VALUES(?,'india',?,?,?) ON CONFLICT(source,scope) DO UPDATE SET
    lease=excluded.lease, until_ms=excluded.until_ms,batch=excluded.batch
    WHERE discovery_sources.lease < excluded.lease`)
          .bind(
            key,
            batch.checkedAt,
            start + (delay || boardLifetime),
            JSON.stringify(batch),
          );
      }),
    );
    await db.batch(writes);
  }
}

export async function indexedBoards(
  db: D1Database,
  source: Employer,
  scope: Scope,
): Promise<Batch | undefined> {
  const rows = await db
    .prepare(`SELECT source,batch,until_ms FROM discovery_sources
 WHERE source GLOB ? AND scope='india' ORDER BY source`)
    .bind(`board:${source}:*`)
    .all<{ source: string; batch: string; until_ms: number }>();
  if (!rows.results.length) return;
  const now = Date.now();
  const batches: Batch[] = [];
  let rejected = 0,
    overlaps = 0;
  for (const row of rows.results) {
    if (
      !Object.hasOwn(boards[source], row.source.split(":")[2] ?? "") ||
      row.until_ms <= now + 40000
    )
      continue;
    const batch: Batch = JSON.parse(row.batch);
    if (Date.parse(batch.checkedAt) + boardLifetime <= now + 40000) continue;
    rejected += batch.rejected;
    overlaps += batch.overlaps ?? 0;
    if (completeCoverage(batch)) batches.push(batch);
  }
  const listings = batches.flatMap((b) =>
    b.listings.filter((l) => inScope(l.location, scope)),
  );
  const missingBoards = Object.keys(boards[source]).length - batches.length;
  return {
    source,
    checkedAt: new Date(
      Math.min(now, ...batches.map((b) => Date.parse(b.checkedAt))),
    ).toISOString(),
    status: listings.length ? "ok" : batches.length ? "empty" : "failed",
    pagesRead: batches.length,
    missingBoards,
    rejected,
    overlaps,
    retryAfter: null,
    truncated: batches.some((b) => b.truncated),
    listings,
  };
}
