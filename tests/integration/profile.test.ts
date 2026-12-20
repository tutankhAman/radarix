import { readFileSync } from "node:fs";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { afterAll, beforeAll, expect, test } from "vitest";

const runtime = new Miniflare(
  convertV4MiniflareOptions({
    workers: [
      {
        name: "storage",
        script: "export default {fetch(){return new Response()}}",
        modules: true,
        d1Databases: ["DB"],
      },
    ],
  }),
);
const db = await runtime.getD1Database("DB", "storage");

import { blank } from "../../src/onboarding/profile";
import worker from "../../src/worker";

beforeAll(async () => {
  for (const file of ["0005_profiles", "0006_accounts"])
    for (const sql of readFileSync(`migrations/${file}.sql`, "utf8").split(";"))
      if (sql.trim()) await db.prepare(sql).run();
});
afterAll(() => runtime.dispose());
const origin = "https://sprout.example";
const env = { DB: db, BETTER_AUTH_SECRET: crypto.randomUUID() };
const profile = { ...blank, name: "Robin", year: "2031" };
function call(
  method: string,
  cookie = "",
  value?: unknown,
  id = "",
  path = "profile",
  site = origin,
) {
  const body = JSON.stringify(value);
  return worker.fetch(
    new Request(`${origin}/api/${path}`, {
      method,
      body,
      headers: {
        origin: site,
        cookie,
        "x-sprout-profile": "1",
        "x-sprout-user": id,
        "content-type": "application/json",
        "content-length": String(Buffer.byteLength(body ?? "")),
      },
    }),
    env,
  );
}
const password = crypto.randomUUID().slice(0, 8);
test("registration rejects passwords shorter than eight characters", async () => {
  const res = await call(
    "POST",
    "",
    { username: "short_test", password: password.slice(0, 7) },
    "",
    "auth/register",
  );
  expect(res.status).toBe(400);
});
async function enter(username: string, mode = "register") {
  const res = await call(
    "POST",
    "",
    { username, password },
    "",
    `auth/${mode}`,
  );
  expect(res.status).toBe(200);
  const header = res.headers.get("set-cookie") ?? "";
  expect(header).toMatch(/HttpOnly/i);
  expect(header).toMatch(/Secure/i);
  const cookie = header.split(";")[0] ?? "";
  const current = await call("GET", cookie);
  expect(current.headers.get("cache-control")).toContain("no-store");
  const account = (await current.json()) as {
    id: string;
    username: string;
    saved: unknown;
  };
  expect(account.username).toBe(username);
  return { ...account, cookie };
}
test("Better Auth isolates two users and restores the same student on another device", async () => {
  const a = await enter("robin");
  const b = await enter("robin_two");
  const body = { profile, revision: null };
  expect((await call("PUT", "", body, a.id)).status).toBe(401);
  expect((await call("PUT", b.cookie, body, a.id)).status).toBe(409);
  const first = await call("PUT", a.cookie, body, a.id);
  expect(first.status).toBe(200);
  const value = (await first.json()) as { revision: string };
  expect((await call("PUT", a.cookie, body, a.id)).status).toBe(409);
  expect(
    (await call("DELETE", b.cookie, { revision: value.revision }, b.id)).status,
  ).toBe(409);
  expect(await (await call("GET", b.cookie)).json()).toMatchObject({
    saved: null,
  });
  const device = await enter("robin", "login");
  expect(device.saved).toEqual(value);
  expect((await call("POST", a.cookie, {}, "", "auth/logout")).status).toBe(
    200,
  );
  expect(await (await call("GET", a.cookie)).json()).toBeNull();
  expect((await call("PUT", a.cookie, value, a.id)).status).toBe(401);
  const edit = await call(
    "PUT",
    device.cookie,
    { profile: blank, revision: value.revision },
    device.id,
  );
  const { revision } = (await edit.json()) as { revision: string };
  expect((await call("PUT", device.cookie, value, device.id)).status).toBe(409);
  expect(
    (await call("DELETE", device.cookie, { revision }, device.id)).status,
  ).toBe(200);
  expect(
    (await call("PUT", device.cookie, { profile, revision }, device.id)).status,
  ).toBe(409);
});
test("rejects bad credentials, direct auth routes, cross-site writes, oversized and expired profiles", async () => {
  const a = await enter("test_3");
  expect(
    (
      await call(
        "POST",
        "",
        { username: a.username, password: crypto.randomUUID() },
        "",
        "auth/login",
      )
    ).ok,
  ).toBe(false);
  expect((await call("POST", "", {}, "", "auth/sign-up/email")).status).toBe(
    404,
  );
  const body = { profile, revision: null };
  expect(
    (
      await call(
        "PUT",
        a.cookie,
        body,
        a.id,
        "profile",
        "https://other.example",
      )
    ).status,
  ).toBe(403);
  expect(
    (await call("PUT", a.cookie, { ...body, owner: "bad" }, a.id)).status,
  ).toBe(400);
  expect(
    (
      await call(
        "PUT",
        a.cookie,
        { ...body, profile: { ...profile, name: "x".repeat(8200) } },
        a.id,
      )
    ).status,
  ).toBe(413);
  expect((await call("PUT", a.cookie, body, a.id)).status).toBe(200);
  await db.prepare("UPDATE student_profiles SET expires_at=0").run();
  expect(await (await call("GET", a.cookie)).json()).toMatchObject({
    saved: null,
  });
  expect((await call("PUT", a.cookie, body, a.id)).status).toBe(200);
  expect(
    await db.prepare("SELECT count(*) AS n FROM student_profiles").first("n"),
  ).toBe(1);
});

test("sign-out can be retried when D1 does not remove the session", async () => {
  const a = await enter("logout_test");
  await db
    .prepare(
      'CREATE TRIGGER hold_session BEFORE DELETE ON "session" BEGIN SELECT RAISE(IGNORE); END',
    )
    .run();
  try {
    const failure = await call("POST", a.cookie, {}, "", "auth/logout");
    expect(failure.status).toBe(503);
    expect(failure.headers.has("set-cookie")).toBe(false);
  } finally {
    await db.prepare("DROP TRIGGER hold_session").run();
  }
  expect((await call("POST", a.cookie, {}, "", "auth/logout")).status).toBe(
    200,
  );
  expect(await (await call("GET", a.cookie)).json()).toBeNull();
});
