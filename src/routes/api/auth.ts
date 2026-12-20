import { betterAuth } from "better-auth";
import { username } from "better-auth/plugins/username";
import { z } from "zod";
import { minPasswordLength } from "../../lib/password";
import type { RadarEnv } from "./radar";

export type AuthEnv = RadarEnv & { BETTER_AUTH_SECRET?: string };
export function auth(req: Request, env: AuthEnv) {
  if (!env.DB || !env.BETTER_AUTH_SECRET) throw Error("Missing auth binding");
  return betterAuth({
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: new URL(req.url).origin,
    emailAndPassword: {
      enabled: true,
      minPasswordLength,
      maxPasswordLength: 128,
    },
    plugins: [username()],
    advanced: {
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      cookiePrefix: "sprout",
    },
    session: { expiresIn: 7 * 86400, disableSessionRefresh: true },
    telemetry: { enabled: false },
    logger: { disabled: true },
  });
}
export function sameSite(req: Request) {
  const origin = req.headers.get("origin");
  return (
    req.headers.get("x-sprout-profile") === "1" &&
    (origin === null || origin === new URL(req.url).origin) &&
    (req.headers.get("sec-fetch-site") ?? "same-origin") === "same-origin"
  );
}
export function bounded(req: Request) {
  const length = Number(req.headers.get("content-length"));
  return (
    req.headers.get("content-type")?.split(";")[0] === "application/json" &&
    Number.isInteger(length) &&
    length > 0 &&
    length <= 8192
  );
}
const credentials = z.strictObject({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,30}$/),
  password: z.string().min(minPasswordLength).max(128),
});
export async function login(req: Request, env: AuthEnv, path: string) {
  const reply = (status: number) =>
    new Response(null, { status, headers: { "cache-control": "no-store" } });
  if (
    req.method !== "POST" ||
    !["/api/auth/register", "/api/auth/login", "/api/auth/logout"].includes(
      path,
    )
  )
    return reply(404);
  if (!sameSite(req) || !bounded(req)) return reply(403);
  const logout = path === "/api/auth/logout";
  const register = path === "/api/auth/register";
  try {
    const body: unknown = await req.json().catch(() => null);
    let input: Record<string, string> = {};
    if (!logout) {
      const parsed = credentials.safeParse(body);
      if (!parsed.success) return reply(400);
      if (
        env.LIMIT &&
        !(
          await env.LIMIT.limit({
            key: `login:${req.headers.get("CF-Connecting-IP") ?? "local"}`,
          })
        ).success
      )
        return reply(429);
      const { username: name, password } = parsed.data;
      input = register
        ? { username: name, password, name, email: `${name}@students.invalid` }
        : { username: name, password };
    }
    const endpoint = logout
      ? "sign-out"
      : register
        ? "sign-up/email"
        : "sign-in/username";
    const headers = new Headers(req.headers);
    headers.delete("content-length");
    const service = auth(req, env);
    const current = logout ? await service.api.getSession({ headers }) : null;
    const res = await service.handler(
      new Request(new URL(`/api/auth/${endpoint}`, req.url), {
        method: "POST",
        headers,
        body: JSON.stringify(input),
      }),
    );
    // Better Auth clears cookies even when its session delete fails.
    if (
      logout &&
      (!res.ok ||
        (current &&
          (await env.DB?.prepare('SELECT 1 FROM "session" WHERE id=?')
            .bind(current.session.id)
            .first())))
    )
      return reply(503);
    const result = reply(res.ok ? 200 : res.status);
    for (const cookie of res.headers.getSetCookie())
      result.headers.append("set-cookie", cookie);
    return result;
  } catch {
    return reply(503);
  }
}
