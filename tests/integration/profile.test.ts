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
  for (const sql of readFileSync("migrations/0005_profiles.sql", "utf8").split(
    ";",
  ))
    if (sql.trim()) await db.prepare(sql).run();
});
afterAll(() => runtime.dispose());
const origin = "https://sprout.example";
const profile = { ...blank, name: "Robin", year: "2031" };
function call(method = "GET", cookie = "", value?: unknown, site = origin) {
  const body = JSON.stringify(value);
  return worker.fetch(
    new Request(`${origin}/api/profile`, {
      method,
      body,
      headers: {
        origin: site,
        cookie,
        "x-sprout-profile": "1",
        "content-type": "application/json",
        "content-length": String(Buffer.byteLength(body ?? "")),
      },
    }),
    { DB: db },
  );
}
test("anonymous cookie isolates two browsers and stale tabs cannot edit or resurrect a deleted profile", async () => {
  const created = await call("PUT", "", { revision: null, profile });
  expect(created.status).toBe(200);
  const header = created.headers.get("set-cookie") ?? "";
  expect(header).toMatch(
    /^__Host-sprout-student=.*HttpOnly; SameSite=Strict; Max-Age=2592000; Secure$/,
  );
  const cookie = header.split(";")[0] ?? "";
  const first = (await created.json()) as { revision: string };
  expect(await (await call()).json()).toBeNull();
  expect(await (await call("GET", cookie)).json()).toEqual({
    profile,
    revision: first.revision,
  });
  expect((await call("GET", cookie)).headers.get("cache-control")).toContain(
    "no-store",
  );
  const other = await call("PUT", "", { profile: blank, revision: null });
  const alternate = other.headers.get("set-cookie")?.split(";")[0];
  expect((await call("PUT", alternate, first)).status).toBe(409);
  expect(
    (await call("DELETE", alternate, { revision: first.revision })).status,
  ).toBe(409);
  const edit = await call("PUT", cookie, {
    profile: blank,
    revision: first.revision,
  });
  expect(edit.status).toBe(200);
  expect((await call("PUT", cookie, first)).status).toBe(409);
  const { revision } = (await edit.json()) as { revision: string };
  expect(
    (await call("DELETE", cookie, { revision })).headers.get("set-cookie"),
  ).toContain("Max-Age=0");
  expect(await (await call("GET", cookie)).json()).toBeNull();
  expect((await call("PUT", cookie, { revision, profile })).status).toBe(409);
});
test("invalid, cross-site, oversized and expired profile requests fail safely", async () => {
  const body = { profile, revision: null };
  expect((await call("PUT", "", body, "https://other.example")).status).toBe(
    403,
  );
  expect((await call("PUT", "", { ...body, owner: "someone" })).status).toBe(
    400,
  );
  expect(
    (
      await call("PUT", "", {
        ...body,
        profile: { ...profile, name: "x".repeat(8200) },
      })
    ).status,
  ).toBe(413);
  const created = await call("PUT", "", body);
  const cookie = created.headers.get("set-cookie")?.split(";")[0];
  await db.prepare("UPDATE student_profiles SET expires_at=0").run();
  expect(await (await call("GET", cookie)).json()).toBeNull();
  await call("PUT", "", body);
  expect(
    await db.prepare("SELECT count(*) AS n FROM student_profiles").first("n"),
  ).toBe(1);
});
