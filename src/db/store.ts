import type { D1Database } from "@cloudflare/workers-types";
import { type SQL, sql } from "drizzle-orm";
import { SQLiteAsyncDialect } from "drizzle-orm/sqlite-core";

const dialect = new SQLiteAsyncDialect();

export type Review = {
  parentRunId: string;
  itemId: string;
  revision: number;
  field: "eligibility";
  value: string;
  evidence: string;
  actor: string;
};
export type Snapshot = {
  runId: string;
  requestId: string;
  caseId: string;
  parentRunId: string | null;
  reviewQueue: { key: string }[];
  [k: string]: unknown;
};

type Stored = { snapshot: string | null };
function present(value: string) {
  return typeof value === "string" && value.trim().length > 0;
}
function validClaim(
  owner: string,
  requestId: string,
  fingerprint: string,
  review?: Review,
) {
  if (![owner, requestId, fingerprint].every(present)) return false;
  return (
    !review ||
    (review.revision === 0 &&
      review.field === "eligibility" &&
      [
        review.parentRunId,
        review.itemId,
        review.actor,
        review.value,
        review.evidence,
      ].every(present))
  );
}

// Retries may serialize the same JSON object with a different property order.
function encode(value: unknown) {
  return JSON.stringify(value, (_key, item: unknown) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.entries(item).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        )
      : item,
  );
}

function claim(
  owner: string,
  requestId: string,
  fingerprint: string,
  review?: Review,
  runId?: string,
) {
  const parent = review?.parentRunId ?? null;
  const item = review?.itemId ?? null;
  const amendment = review ? encode(review) : null;
  const insert = sql`
    INSERT INTO requests(request_id, owner, fingerprint, parent_run_id, item_id, amendment, reserved_at)
    SELECT ${requestId}, ${owner}, ${fingerprint}, ${parent}, ${item}, ${amendment}, unixepoch()
    WHERE NOT EXISTS (SELECT 1 FROM runs WHERE run_id = ${runId ?? null})
      AND (${parent} IS NULL OR EXISTS (
        SELECT 1 FROM review_items i
        JOIN runs r USING(run_id)
        JOIN requests q USING(request_id)
        WHERE i.run_id = ${parent} AND i.item_id = ${item} AND q.owner = ${owner}
      ))
    ON CONFLICT DO NOTHING`;
  const matches = sql`
    q.request_id = ${requestId} AND q.owner = ${owner}
    AND q.fingerprint = ${fingerprint} AND q.amendment IS ${amendment}`;
  return { insert, matches };
}

export class Store {
  constructor(private readonly db: D1Database) {}
  private statement(query: SQL) {
    const { sql, params } = dialect.sqlToQuery(query);
    return this.db.prepare(sql).bind(...params);
  }

  async reserve(
    owner: string,
    requestId: string,
    fingerprint: string,
    review?: Review,
  ): Promise<"new" | "pending" | "conflict" | Snapshot> {
    if (!validClaim(owner, requestId, fingerprint, review)) return "conflict";
    const { insert, matches } = claim(owner, requestId, fingerprint, review);
    // The 25-second upstream timeout leaves ample time to save before reclamation.
    const [, created, current] = await this.db.batch<Stored>([
      this.statement(sql`
        DELETE FROM requests WHERE owner = ${owner}
        AND (request_id = ${requestId} OR parent_run_id = ${review?.parentRunId ?? null})
        AND reserved_at <= unixepoch() - 120
        AND NOT EXISTS (SELECT 1 FROM runs WHERE runs.request_id = requests.request_id)`),
      this.statement(insert),
      this.statement(sql`
        SELECT r.snapshot FROM requests q LEFT JOIN runs r USING(request_id)
        WHERE ${matches}`),
    ]);
    if (created?.meta.changes) return "new";
    if (!current?.results[0]) return "conflict";
    return current.results[0].snapshot
      ? JSON.parse(current.results[0].snapshot)
      : "pending";
  }

  async save(
    owner: string,
    requestId: string,
    fingerprint: string,
    snapshot: Snapshot,
    review?: Review,
  ): Promise<Snapshot> {
    if (
      !validClaim(owner, requestId, fingerprint, review) ||
      snapshot.requestId !== requestId ||
      !present(snapshot.runId) ||
      !present(snapshot.caseId) ||
      !snapshot.reviewQueue.every((item) => present(item.key)) ||
      snapshot.parentRunId !== (review?.parentRunId ?? null) ||
      new Set(snapshot.reviewQueue.map((item) => item.key)).size !==
        snapshot.reviewQueue.length
    )
      throw Error("conflict");
    const { runId } = snapshot;
    const { insert, matches } = claim(
      owner,
      requestId,
      fingerprint,
      review,
      runId,
    );
    const data = encode({ ...snapshot, archiveStatus: "saved" });
    // The queue is always derived from the stored run, never from a retry's payload.
    const [, , , stored] = await this.db.batch<Stored>([
      this.statement(insert),
      this.statement(sql`
        INSERT INTO runs(run_id, request_id, snapshot)
        SELECT ${runId}, q.request_id, ${data} FROM requests q
        WHERE ${matches}
        ON CONFLICT DO NOTHING`),
      this.statement(sql`
        INSERT INTO review_items(run_id, item_id)
        SELECT r.run_id, json_extract(item.value, '$.key')
        FROM runs r JOIN requests q USING(request_id)
        CROSS JOIN json_each(r.snapshot, '$.reviewQueue') item
        WHERE ${matches} AND r.run_id = ${runId}
        ON CONFLICT(run_id, item_id) DO NOTHING`),
      this.statement(sql`
        SELECT r.snapshot FROM runs r JOIN requests q USING(request_id)
        WHERE ${matches} AND r.run_id = ${runId}`),
    ]);
    if (stored?.results[0]?.snapshot !== data) throw Error("conflict");
    return JSON.parse(data);
  }

  async get(owner: string, runId: string): Promise<Snapshot | null> {
    const row = await this.statement(sql`
      SELECT r.snapshot FROM runs r JOIN requests q USING(request_id)
      WHERE r.run_id = ${runId} AND q.owner = ${owner}`).first<Stored>();
    return row?.snapshot ? JSON.parse(row.snapshot) : null;
  }

  async release(owner: string, requestId: string): Promise<void> {
    await this.statement(sql`
      DELETE FROM requests
      WHERE request_id = ${requestId} AND owner = ${owner}
        AND NOT EXISTS (SELECT 1 FROM runs WHERE request_id = ${requestId})`).run();
  }
}
