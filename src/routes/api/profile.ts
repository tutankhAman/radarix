import { z } from "zod";
import { schema } from "../../onboarding/profile";
import type { RadarEnv } from "./radar";

const age = 30 * 86400;
const write = z.strictObject({
  profile: schema,
  revision: z.uuid().nullable(),
});
const remove = z.strictObject({ revision: z.uuid() });
function reply(value: unknown, status = 200, cookie?: string) {
  const headers = new Headers({
    "cache-control": "private, no-store",
    vary: "Cookie",
  });
  if (cookie) headers.set("set-cookie", cookie);
  return Response.json(value, { status, headers });
}
async function digest(token: string) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function studentProfile(req: Request, env: RadarEnv) {
  const { method, headers } = req;
  const url = new URL(req.url);
  const local =
    url.protocol === "http:" &&
    ["127.0.0.1", "localhost"].includes(url.hostname);
  const name = local ? "sprout-local" : "__Host-sprout-student";
  const cookie = (token: string) =>
    `${name}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${token ? age : 0}${local ? "" : "; Secure"}`;
  if (!["GET", "PUT", "DELETE"].includes(method)) return reply(null, 405);
  const origin = headers.get("origin");
  if (
    headers.get("x-sprout-profile") !== "1" ||
    (origin !== null && origin !== url.origin) ||
    (headers.get("sec-fetch-site") ?? "same-origin") !== "same-origin"
  )
    return reply(null, 403);
  const raw = headers
    .get("cookie")
    ?.split(";")
    .map((v) => v.trim())
    .find((v) => v.startsWith(`${name}=`))
    ?.slice(name.length + 1);
  const token = z.uuid().safeParse(raw).data;
  if (!token && method === "GET") return reply(null);
  const db = env.DB;
  if (!db) return reply(null, 503);
  try {
    const now = Date.now();
    const secret = token ?? crypto.randomUUID();
    const owner = await digest(secret);
    if (method === "GET") {
      const row = await db
        .prepare(
          "SELECT profile,revision FROM student_profiles WHERE owner_hash=? AND expires_at>?",
        )
        .bind(owner, now)
        .first<{ profile: string; revision: string }>();
      return reply(
        row
          ? {
              profile: schema.parse(JSON.parse(row.profile)),
              revision: row.revision,
            }
          : null,
      );
    }
    if (headers.get("content-type")?.split(";")[0] !== "application/json")
      return reply(null, 415);
    const length = Number(headers.get("content-length"));
    if (!Number.isInteger(length) || length < 1 || length > 8192)
      return reply(null, 413);
    const body: unknown = await req.json().catch(() => null);
    if (method === "DELETE") {
      const parsed = remove.safeParse(body);
      if (!parsed.success) return reply(null, 400);
      if (!token) return reply(null, 409);
      const deleted = await db
        .prepare(
          "DELETE FROM student_profiles WHERE owner_hash=? AND revision=?",
        )
        .bind(owner, parsed.data.revision)
        .run();
      return deleted.meta.changes
        ? reply(null, 200, cookie(""))
        : reply(null, 409);
    }
    const parsed = write.safeParse(body);
    if (!parsed.success) return reply(null, 400);
    const { profile, revision } = parsed.data;
    if (!token && revision) return reply(null, 409);
    if (
      env.LIMIT &&
      !(
        await env.LIMIT.limit({
          key: `profile:${headers.get("CF-Connecting-IP") ?? "local"}`,
        })
      ).success
    )
      return reply(null, 429);
    const next = crypto.randomUUID();
    const payload = JSON.stringify(profile);
    const expiry = now + age * 1000;
    const stmt = revision
      ? db
          .prepare(
            "UPDATE student_profiles SET profile=?,revision=?,expires_at=? WHERE owner_hash=? AND revision=? AND expires_at>?",
          )
          .bind(payload, next, expiry, owner, revision, now)
      : db
          .prepare(
            "INSERT OR IGNORE INTO student_profiles (owner_hash,profile,revision,expires_at) VALUES(?,?,?,?)",
          )
          .bind(owner, payload, next, expiry);
    const [, changed] = await db.batch([
      db.prepare("DELETE FROM student_profiles WHERE expires_at<=?").bind(now),
      stmt,
    ]);
    if (!changed?.meta.changes) return reply(null, 409);
    return reply({ profile, revision: next }, 200, cookie(secret));
  } catch {
    return reply(null, 503);
  }
}
