import type { D1Database } from "@cloudflare/workers-types";
import { boardLifetime, indexedBoards } from "./board-index";
import {
  type Batch,
  completeCoverage,
  type Discovery,
  type Scope,
  type Source,
} from "./contracts";
import { extract } from "./extract";
import { digest } from "./fit/gateway";
import type { Passage } from "./fit/passages";
import { inputs } from "./fit/passages";
import { fetchSource } from "./providers";
import { safeLink } from "./providers/links";

const revision = 4;
const refreshMargin = 40000;
export const hour = 3600000;
export function freshness(batch: Batch) {
  return Math.min(
    Date.parse(batch.checkedAt) +
      (batch.missingBoards === undefined ? hour : boardLifetime),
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
async function pin(batch: Batch, passages: Record<string, Passage>) {
  await Promise.all(
    batch.listings.map(async (row) => {
      const input = passages[row.id];
      if (input && row.source === "jobicy")
        row.fitHash = await digest(row.id, input);
    }),
  );
}
async function cached(json: string): Promise<Batch> {
  const {
    extractor,
    fitInputs,
    ...batch
  }: Batch & { extractor?: number; fitInputs?: Record<string, Passage> } =
    JSON.parse(json);
  if (extractor === revision && fitInputs) await pin(batch, fitInputs);
  if (extractor !== revision) {
    for (const row of batch.listings) {
      delete row.fitHash;
      row.details = extract(null).details;
      row.cohorts = null;
      row.deadline = null;
    }
  }
  return batch;
}
export async function load(
  db: D1Database,
  source: Source,
  scope: Scope,
  signal: AbortSignal,
): Promise<Batch> {
  if (source !== "jobicy" && source !== "himalayas") {
    const indexed = await indexedBoards(db, source, scope);
    if (indexed) return indexed;
  }
  const lease = crypto.randomUUID(),
    now = Date.now();
  // Retain a usable prior batch during an early upgrade. A negative revision
  // marks the lease and keeps concurrent readers from starting another fetch.
  const claim = await db
    .prepare(`INSERT INTO discovery_sources(source,scope,lease,until_ms) VALUES(?,?,?,?)
ON CONFLICT(source,scope) DO UPDATE SET lease=excluded.lease,until_ms=excluded.until_ms,
batch=CASE WHEN discovery_sources.until_ms>? THEN json_set(discovery_sources.batch,'$.extractor',-1) END
WHERE discovery_sources.until_ms<=? OR (
  json_type(discovery_sources.batch,'$.listings[0]')='object'
  AND coalesce(json_extract(discovery_sources.batch,'$.extractor'),0) NOT IN (-1,?)
  AND json_extract(discovery_sources.batch,'$.pageFailure') IS NULL
  AND json_extract(discovery_sources.batch,'$.retryAfter') IS NULL
  AND json_extract(discovery_sources.batch,'$.internshipFailure') IS NULL
) RETURNING batch`)
    .bind(source, scope, lease, now + 12000, now, now, revision)
    .first<{ batch: string | null }>();
  if (!claim) {
    for (let i = 0; i < 16; i++) {
      signal.throwIfAborted();
      const stored = await db
        .prepare(
          "SELECT batch,until_ms FROM discovery_sources WHERE source=? AND scope=?",
        )
        .bind(source, scope)
        .first<{ batch: string | null; until_ms: number }>();
      if (stored?.batch) {
        const batch = await cached(stored.batch);
        if (
          stored.until_ms <= Date.now() ||
          freshness(batch) <= Date.now() + refreshMargin
        )
          return {
            ...unavailable(source, "stale"),
            retryAfter: Math.max(
              0,
              Math.ceil((stored.until_ms - Date.now()) / 1000),
            ),
          };
        return batch;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return unavailable(source, "failed");
  }
  // The shared refresh has its own deadline. A disconnected caller must not cache a provider outage.
  let batch = await fetchSource(source, scope, AbortSignal.timeout(8000)).catch(
    () => unavailable(source, "failed"),
  );
  if (
    claim.batch &&
    (batch.status === "failed" || batch.status === "throttled")
  ) {
    const previous = await cached(claim.batch);
    if (freshness(previous) > Date.now() + refreshMargin) {
      batch = {
        ...previous,
        refreshFailure: batch.status,
        pagesRead: 0,
        retryAfter: batch.retryAfter,
      };
    }
  }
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
  const fitInputs = inputs(batch.listings);
  await pin(batch, fitInputs);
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
      JSON.stringify({
        ...batch,
        fitInputs,
        extractor: revision,
      }),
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

export async function previousLinks(
  db: D1Database,
  scope: Scope,
  until: number,
): Promise<Discovery["previous"]> {
  const row = await db
    .prepare(
      "SELECT batch FROM discovery_sources WHERE source='himalayas' AND scope=? AND until_ms>?",
    )
    .bind(scope, Date.now())
    .first<{ batch: string | null }>();
  if (!row?.batch) return;
  const { checkedAt, listings }: Batch = JSON.parse(row.batch);
  const seen = Date.parse(checkedAt);
  // Keep the entire snapshot safe to reopen through its validity window.
  if (!(seen <= Date.now() && seen + 24 * hour > until)) return;
  const items = listings
    .flatMap(
      ({ source, company, title, location, url, expiresAt, deadline }) =>
        source === "himalayas" &&
        expiresAt &&
        Date.parse(expiresAt) > until &&
        (!deadline || Date.parse(deadline) > until) &&
        safeLink(source, url)
          ? [{ company, title, location, url, expiresAt }]
          : [],
    )
    .slice(0, 80);
  return items.length ? { checkedAt, items } : undefined;
}
