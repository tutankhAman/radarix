import { z } from "zod";
import { schema } from "../../onboarding/profile";
import { type AuthEnv, auth, bounded, sameSite } from "./auth";

const age = 30 * 86400;
const write = z.strictObject({
  profile: schema,
  revision: z.uuid().nullable(),
});
const remove = z.strictObject({ revision: z.uuid() });
function reply(value: unknown, status = 200) {
  const headers = new Headers({
    "cache-control": "private, no-store",
    vary: "Cookie",
  });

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
export async function studentProfile(req: Request, env: AuthEnv) {
  const { method, headers } = req;
  if (!sameSite(req)) return reply(null, 403);
  if (!["GET", "PUT", "DELETE"].includes(method)) return reply(null, 405);
  if (!headers.has("cookie")) return reply(null, method === "GET" ? 200 : 401);
  const db = env.DB;
  if (!db) return reply(null, 503);
  try {
    const session = await auth(req, env).api.getSession({ headers });
    if (!session) return reply(null, method === "GET" ? 200 : 401);
    const identity = { id: session.user.id, username: session.user.username };
    const owner = await digest(identity.id);
    const now = Date.now();
    if (method === "GET") {
      const row = await db
        .prepare(
          "SELECT profile,revision FROM student_profiles WHERE owner_hash=? AND expires_at>?",
        )
        .bind(owner, now)
        .first<{ profile: string; revision: string }>();
      return reply({
        ...identity,
        saved: row
          ? {
              profile: schema.parse(JSON.parse(row.profile)),
              revision: row.revision,
            }
          : null,
      });
    }
    if (headers.get("x-sprout-user") !== identity.id) return reply(null, 409);
    if (!bounded(req)) return reply(null, 413);
    const body: unknown = await req.json().catch(() => null);
    if (method === "DELETE") {
      const parsed = remove.safeParse(body);
      if (!parsed.success) return reply(null, 400);

      const deleted = await db
        .prepare(
          "DELETE FROM student_profiles WHERE owner_hash=? AND revision=?",
        )
        .bind(owner, parsed.data.revision)
        .run();
      return deleted.meta.changes ? reply(null) : reply(null, 409);
    }
    const parsed = write.safeParse(body);
    if (!parsed.success) return reply(null, 400);
    const { profile, revision } = parsed.data;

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
    return reply({ profile, revision: next });
  } catch {
    return reply(null, 503);
  }
}
