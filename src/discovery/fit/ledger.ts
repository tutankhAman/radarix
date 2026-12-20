import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import type { Scope } from "../contracts";
import { digest, interpret } from "./gateway";
import type { Passage } from "./passages";

// Non-renewing pilot. Reserve one cent per check, including the workflow fee.
// Failed and interrupted checks count, and deleting expired evidence never resets spend.
export const limit = 32;
export function enabled(grant: string | undefined, now = Date.now()) {
  const [time, balance, ...rest] = (grant ?? "").split("/");
  const start = Number(time),
    cents = Number(balance);
  return (
    rest.length === 0 &&
    Number.isSafeInteger(start) &&
    start <= now &&
    now - start < 12 * 3600000 &&
    Number.isSafeInteger(cents) &&
    cents >= 400
  );
}
export async function reserve(
  db: D1Database,
  key: string,
  scope: Scope,
  checked: string,
  id: string,
  until: number,
) {
  const ticket = crypto.randomUUID();
  const result = await db
    .prepare(`INSERT OR IGNORE INTO discovery_fit(digest,scope,checked_at,listing,ticket,until_ms)
 SELECT ?,?,?,?,?,? WHERE (SELECT count(*) FROM discovery_fit) < ?`)
    .bind(key, scope, checked, id, ticket, until, limit)
    .run();
  return result.meta.changes ? ticket : null;
}
export async function passages(
  db: D1Database,
  scope: string,
  checked: string,
): Promise<Record<string, Passage>> {
  const raw = await db
    .prepare(
      `SELECT json_extract(batch,'$.fitInputs') as inputs FROM discovery_sources WHERE source='jobicy' AND scope=? AND json_extract(batch,'$.checkedAt')=? AND until_ms>?`,
    )
    .bind(scope, checked, Date.now())
    .first<string>("inputs");
  return raw ? JSON.parse(raw) : {};
}
export async function redeem(req: Request, db: D1Database, key: string) {
  if (req.method !== "POST" || Number(req.headers.get("content-length")) !== 36)
    return new Response(null, { status: 400 });
  const ticket = z.uuid().safeParse(await req.text());
  if (!ticket.success) return new Response(null, { status: 400 });
  const claim = await db
    .prepare(
      "UPDATE discovery_fit SET ticket=NULL WHERE ticket=? AND until_ms>? RETURNING digest,scope,checked_at,listing,until_ms",
    )
    .bind(ticket.data, Date.now())
    .first<{
      digest: string;
      scope: string;
      checked_at: string;
      listing: string;
      until_ms: number;
    }>();
  if (!claim) return new Response(null, { status: 404 });
  const input = (await passages(db, claim.scope, claim.checked_at))[
    claim.listing
  ];
  if (!input || (await digest(claim.listing, input)) !== claim.digest)
    return new Response(null, { status: 410 });
  const result = await interpret(key, input);
  await db
    .prepare("UPDATE discovery_fit SET result=? WHERE digest=? AND until_ms>?")
    .bind(JSON.stringify(result), claim.digest, Date.now())
    .run();
  return new Response("checked");
}
