import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import type { Discovery } from "../contracts";
import { digest, run } from "./gateway";
import { enabled, limit, passages, reserve } from "./ledger";
import { type Report, report } from "./schema";

export type FitEnv = {
  FIT_API_KEY?: string;
  MODEL_API_KEY?: string;
  FIT_GRANT?: string;
};
type Saved = { digest: string; result: string | null; until_ms: number };
export async function fitRequest(
  req: Request,
  db: D1Database,
  env: FitEnv,
  search: Discovery,
  allow: () => Promise<boolean>,
) {
  const reply = (data: unknown, status = 200) =>
    Response.json(data, { status, headers: { "cache-control": "no-store" } });
  const error = (status: number) =>
    reply({ error: "Check unavailable" }, status);
  if (req.method !== "GET" && req.method !== "POST") return error(405);
  const checked = search.coverage.find((c) => c.source === "jobicy")?.checkedAt;
  if (!checked || search.policyVersion !== "discovery-v2") return error(410);
  const inputs = await passages(db, search.scope, checked);
  const now = Date.now();
  // Keep the reservation row after the cache expires. No refund for timeouts.
  await db
    .prepare(
      "UPDATE discovery_fit SET digest='expired:'||rowid,result=NULL,ticket=NULL WHERE until_ms<=? AND digest NOT LIKE 'expired:%'",
    )
    .bind(now)
    .run();
  const existing = await db
    .prepare("SELECT digest,result,until_ms FROM discovery_fit")
    .all<Saved>();
  const sourceEnd = await db
    .prepare(
      "SELECT until_ms FROM discovery_sources WHERE source='jobicy' AND scope=? AND json_extract(batch,'$.checkedAt')=?",
    )
    .bind(search.scope, checked)
    .first<number>("until_ms");
  const until = Date.parse(search.validUntil);
  const expired = !sourceEnd || Math.min(sourceEnd, until) - Date.now() < 45000;
  const ready =
    !expired &&
    enabled(env.FIT_GRANT) &&
    !!env.MODEL_API_KEY &&
    !!env.FIT_API_KEY &&
    existing.results.length < limit;
  const options: Record<string, Report | null> = {};
  const keys = new Map<string, string>();

  for (const lead of search.leads) {
    if (
      lead.source !== "jobicy" ||
      !["likely", "review", "confirmed"].includes(lead.action) ||
      !/^jobicy:\d+$/.test(lead.id)
    )
      continue;
    const input = inputs[lead.id];
    const key = lead.fitHash ?? (input ? await digest(lead.id, input) : null);
    if (!key) continue;
    const saved = existing.results.find(
      (r) => r.digest === key && r.until_ms > now,
    );
    if (saved?.result)
      options[lead.id] = report.parse(JSON.parse(saved.result));
    else if (!saved && ready && input) {
      keys.set(lead.id, key);
      options[lead.id] = null;
    }
  }
  if (req.method === "GET") return reply({ options, ready });
  const size = Number(req.headers.get("content-length"));
  if (
    req.headers.get("content-type") !== "application/json" ||
    !Number.isInteger(size) ||
    size < 1 ||
    size > 128
  )
    return error(400);
  const parsed = z
    .strictObject({ id: z.string().regex(/^jobicy:\d+$/) })
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success) return error(400);
  const { id } = parsed.data;
  if (options[id]) return reply(options[id]);
  if (expired) return error(410);
  if (!ready || !env.FIT_API_KEY) return error(503);
  const key = keys.get(id);
  if (!key) return error(409);

  if (until - Date.now() < 45000) return error(410);
  if (!(await allow())) return error(429);
  if (!sourceEnd || Math.min(sourceEnd, until) - Date.now() < 45000)
    return error(410);
  const ticket = await reserve(
    db,
    key,
    search.scope,
    checked,
    id,
    Math.max(until, Math.min(sourceEnd, Date.parse(checked) + 3600000)),
  );
  if (!ticket) return error(409);
  try {
    await run(env.FIT_API_KEY, ticket);
    const saved = await db
      .prepare("SELECT result FROM discovery_fit WHERE digest=? AND until_ms>?")
      .bind(key, Date.now())
      .first<string>("result");
    return saved ? reply(report.parse(JSON.parse(saved))) : error(502);
  } catch {
    return error(502);
  } finally {
    await db
      .prepare("UPDATE discovery_fit SET ticket=NULL WHERE ticket=?")
      .bind(ticket)
      .run();
  }
}
