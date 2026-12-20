import { readFileSync } from "node:fs";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import { Store } from "../../src/db/store";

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
beforeAll(async () => {
  const migration = ["0001_archive", "0002_leases", "0005_demo"]
    .map((name) => readFileSync(`migrations/${name}.sql`, "utf8"))
    .join("\n");
  for (const statement of migration.split(";")) {
    if (statement.trim()) await db.prepare(statement).run();
  }
});
afterAll(() => runtime.dispose());

import { evaluateCase } from "../../scripts/decision-run";
import worker from "../../src/worker";

const token = "t".repeat(42);
const env = {
  DB: db,
  PROBE_TOKEN: token,
  RADAR_API_KEY: "test",
  ARCHIVE_SECRET: "s".repeat(42),
  SCHEDULE_TOKEN: "m".repeat(42),
  LIMIT: { limit: async () => ({ success: true }) },
};
const owner = crypto.randomUUID();
const launch = () => ({
  requestId: crypto.randomUUID(),
  caseId: "morning-five",
});
function send(
  path: string,
  body?: object,
  session: string = owner,
  auth = token,
) {
  const json = JSON.stringify(body);
  return worker.fetch(
    new Request(`https://example.org/api/${path}`, {
      method: !body ? "GET" : path.startsWith("archive/") ? "PUT" : "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${auth}`,
        "x-sprout-session": session,
        "content-length": String(json?.length ?? 0),
      },
      body: json ?? null,
    }),
    env,
  );
}
function mock() {
  const fn = vi.fn(async (_: string, opts: RequestInit) => {
    const caseId = JSON.parse(String(opts.body)).variables.caseId;
    const { result } = await evaluateCase(caseId);
    return Response.json({
      id: crypto.randomUUID(),
      outputs: { result },
      status: "succeeded",
    });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
test("run, replay, refresh and review are isolated, immutable and idempotent", async () => {
  const fn = mock(),
    input = launch();
  expect((await send("runs", input, owner, "invalid")).status).toBe(401);
  const original = await (await send("runs", input)).json();
  expect(original.result.archiveStatus).toBe("saved");
  expect(await (await send("runs", input)).json()).toEqual(original);
  const parentRunId = original.result.runId;
  expect(
    (await send(`runs/${parentRunId}`, undefined, crypto.randomUUID())).status,
  ).toBe(404);
  const path = "reviews/B%3AB-202";
  const review = {
    parentRunId,
    revision: 0,
    field: "eligibility",
    value: "2027",
    requestId: crypto.randomUUID(),
    evidence: "Organizer confirms class of 2027",
  };
  expect((await send(path, { ...review, evidence: " " })).status).toBe(400);
  expect((await send(path, review, crypto.randomUUID())).status).toBe(404);
  const { result: partial } = await evaluateCase("feed-b-down");
  fn.mockResolvedValueOnce(
    Response.json({
      id: crypto.randomUUID(),
      status: "partial-succeeded",
      outputs: { result: { ...partial, caseId: "review-2027" } },
    }),
  );
  expect((await send(path, review)).status).toBe(502);
  const child = await (await send(path, review)).json();
  expect(child.result).toMatchObject({
    parentRunId,
    archiveStatus: "saved",
    reviewQueue: [],
  });
  expect(child.result.shortlist).toHaveLength(2);
  expect(await (await send(path, review)).json()).toEqual(child);
  expect(
    (await send(path, { ...review, requestId: crypto.randomUUID() })).status,
  ).toBe(409);
  expect(await (await send(`runs/${parentRunId}`)).json()).toEqual(original);
  expect(fn).toHaveBeenCalledTimes(3);
});
test("an unsaved result can be stored once without another upstream call", async () => {
  const fn = mock(),
    input = launch();
  vi.spyOn(Store.prototype, "save").mockRejectedValueOnce(Error("outage"));
  const reply = await (await send("runs", input)).json();
  expect(reply.result.archiveStatus).toBe("unsaved");
  const path = `archive/${input.requestId}`;
  expect(
    (await send(path, { retryToken: `${reply.retryToken}x` })).status,
  ).toBe(400);
  const body = { retryToken: reply.retryToken };
  expect((await send(path, body, crypto.randomUUID())).status).toBe(400);
  for (let i = 0; i < 2; i++)
    expect(await (await send(path, body)).json()).toMatchObject({
      result: { runId: reply.result.runId, archiveStatus: "saved" },
    });
  expect(fn).toHaveBeenCalledTimes(1);
});

test("scheduled calls bind the same clock, deduplicate a slot, and reject a different policy", async () => {
  const fn = mock();
  const path = "archive/morning";
  const input = {
    slot: new Date(
      Math.floor((Date.now() - 12600000) / 86400000) * 86400000 + 12600000,
    ).toISOString(),
    caseId: "morning-five",
    policyVersion: "synthetic-v1",
    profileId: "class-2027",
    referenceTime: "2026-12-18T09:00:00+05:30",
  };
  expect((await send(path, input)).status).toBe(401);
  const schedule = (body: object) => send(path, body, owner, "m".repeat(42));
  expect((await schedule({ ...input, policyVersion: "other" })).status).toBe(
    400,
  );
  vi.spyOn(Store.prototype, "save").mockRejectedValueOnce(Error("outage"));
  const failed = await schedule(input);
  expect(failed.status).toBe(503);
  const { result, retryToken } = await failed.json();
  expect(result.archiveStatus).toBe("unsaved");
  const recovery = { requestId: result.requestId, retryToken };
  expect((await send(path, recovery)).status).toBe(401);
  const reply = await (await schedule(recovery)).json();
  expect(reply.result.runId).toBe(result.runId);
  expect(reply.result).toMatchObject({
    caseId: "morning-five",
    archiveStatus: "saved",
    scheduledFor: input.slot,
  });
  expect(await (await schedule(input)).json()).toEqual(reply);
  expect((await send(`runs/${reply.result.runId}`)).status).toBe(404);
  expect(fn).toHaveBeenCalledTimes(1);
});

test("automatic demo access separates owners, protects the schedule and caps concurrent executions", async () => {
  const invoke = mock();
  const input = launch();
  const demo = (
    path: string,
    body?: object,
    session: string = owner,
    enabled = true,
  ) => {
    const data = JSON.stringify(body);
    const bindings = { ...env, PUBLIC_DEMO: enabled ? "true" : "false" };
    return worker.fetch(
      new Request(`https://example.org/api/${path}`, {
        method: !body ? "GET" : path === "archive/morning" ? "PUT" : "POST",
        headers: {
          "content-type": "application/json",
          "content-length": String(data?.length ?? 0),
          "x-sprout-access": "demo",
          "x-sprout-session": session,
        },
        body: data ?? null,
      }),
      bindings,
    );
  };
  expect((await demo("archive/morning", input)).status).toBe(401);
  expect((await demo("runs", input, owner, false)).status).toBe(401);
  expect((await demo("runs", input, "invalid")).status).toBe(401);
  const res = await demo("runs", input);
  expect(res.status).toBe(200);
  const saved = await res.json();
  const path = `runs/${saved.result.runId}`;
  expect((await demo(path, undefined, crypto.randomUUID())).status).toBe(404);
  expect((await send(path)).status).toBe(404);
  expect(await (await demo("runs", input)).json()).toEqual(saved);
  await db.exec("UPDATE demo_usage SET used=499 WHERE feature='radar'");
  const attempts = await Promise.all([
    demo("runs", launch()),
    demo("runs", launch()),
  ]);
  expect(attempts.map((x) => x.status).sort()).toEqual([200, 429]);
  expect((await demo(path)).status).toBe(200);
  expect(invoke).toHaveBeenCalledTimes(2);
});
