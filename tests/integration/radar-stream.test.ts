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
  const migration = ["0001_archive", "0002_leases"]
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
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function send(requestId: string, caseId = "morning-five", key = token) {
  const body = JSON.stringify({ requestId, caseId });
  return worker.fetch(
    new Request("https://local/api/runs", {
      method: "POST",
      body,
      headers: {
        "x-sprout-session": owner,
        authorization: `Bearer ${key}`,
        accept: "application/x-ndjson",
        "content-type": "application/json",
        "content-length": String(body.length),
      },
    }),
    env,
  );
}
const id = () => crypto.randomUUID();
const start = (runId: string) => ({ object: "run.started", id: runId });
const step = (
  title: string,
  index: number,
  outputs: unknown,
  status = "succeeded",
) => ({
  object: "step.completed",
  index,
  status,
  title,
  outputs,
  private: "internal",
});
async function end(runId: string, caseId = "morning-five") {
  const { result } = await evaluateCase(caseId);
  return {
    object: "run.completed",
    id: runId,
    status: result.feedErrors.length ? "partial-succeeded" : "succeeded",
    outputs: { result },
  };
}
function upstream(...frames: unknown[]) {
  const data = frames
    .map((f) => `data: ${f === "[DONE]" ? f : JSON.stringify(f)}\r\n\r\n`)
    .join("");
  return new Response(
    new ReadableStream({
      start(c) {
        const bytes = new TextEncoder().encode(data);
        for (let i = 0; i < bytes.length; i += 13)
          c.enqueue(bytes.slice(i, i + 13));
        c.close();
      },
    }),
    { headers: { "content-type": "text/event-stream; charset=utf-8" } },
  );
}
async function lines(res: Response) {
  expect(res.headers.get("content-type")).toContain("application/x-ndjson");
  const body = await res.text();
  expect(body).not.toContain("internal");
  return body
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
}
test("only allowlisted stages precede the archived result and a replay never bills twice", async () => {
  const runId = id(),
    requestId = id(),
    finish = await end(runId);
  const stage = step("Normalize", 7, { rows: [{}, {}] });
  const mock = vi.fn(async () =>
    upstream(
      start(runId),
      start(runId),
      step("internal", 2, {}),
      stage,
      stage,
      finish,
      "[DONE]",
    ),
  );
  vi.stubGlobal("fetch", mock);
  expect((await send(requestId, "morning-five", "invalid")).status).toBe(401);
  const output = await lines(await send(requestId));
  expect(output).toEqual([
    { kind: "started", runId, requestId },
    {
      kind: "stage",
      stage: "Normalize",
      status: "succeeded",
      count: 2,
      runId,
      requestId,
    },
    {
      kind: "completed",
      runId,
      requestId,
      result: {
        ...finish.outputs.result,
        runId,
        requestId,
        archiveStatus: "saved",
      },
    },
  ]);
  const replay = await send(requestId);
  expect(await replay.json()).toEqual({ result: output[2].result });
  expect(mock).toHaveBeenCalledOnce();
  expect(mock).toHaveBeenCalledWith(
    "https://cloud.xpectrum.dev/v1/runs",
    expect.objectContaining({ body: expect.stringContaining('"stream":true') }),
  );
});
test("a handled feed exception still returns the healthy rows and preserves archive retry", async () => {
  const runId = id(),
    requestId = id(),
    caseId = "feed-a-down",
    finish = await end(runId, caseId);
  vi.stubGlobal("fetch", async () =>
    upstream(
      start(runId),
      step("Feed A", 3, { error_message: "internal" }, "exception"),
      step("Feed B", 5, { status_code: 200, body: '{"listings":[{},{}]}' }),
      finish,
      "[DONE]",
    ),
  );
  vi.spyOn(Store.prototype, "save").mockRejectedValueOnce(Error("internal"));
  const out = await lines(await send(requestId, caseId));
  expect(out.slice(1, 3)).toEqual([
    { kind: "stage", stage: "Feed A", status: "exception", requestId, runId },
    {
      kind: "stage",
      stage: "Feed B",
      status: "succeeded",
      count: 2,
      requestId,
      runId,
    },
  ]);
  expect(out.at(-1)).toMatchObject({
    kind: "completed",
    retryToken: expect.any(String),
    result: { archiveStatus: "unsaved", status: "partial" },
  });
});
test("truncation, a provider error, bad output or mismatched ID never commits a run", async () => {
  const runId = id(),
    finish = await end(runId);
  for (const tail of [
    [finish],
    [finish, { object: "error", message: "internal" }, "[DONE]"],
    [{ ...finish, id: id() }, "[DONE]"],
    [{ ...finish, outputs: {} }, "[DONE]"],
    ["[DONE]"],
  ]) {
    const requestId = id();
    vi.stubGlobal("fetch", async () => upstream(start(runId), ...tail));
    expect(await lines(await send(requestId))).toEqual([
      { kind: "started", runId, requestId },
      { kind: "interrupted", requestId },
    ]);
    expect(await new Store(db).get(owner, runId)).toBeNull();
    expect((await send(requestId)).status).toBe(409);
  }
});
test("an identical repeated completion does not trigger another save", async () => {
  const runId = id(),
    requestId = id(),
    finish = await end(runId);
  const save = vi.spyOn(Store.prototype, "save");
  vi.stubGlobal("fetch", async () =>
    upstream(start(runId), finish, finish, "[DONE]"),
  );
  const output = await lines(await send(requestId));
  expect(output.map((e) => e.kind)).toEqual(["started", "completed"]);
  expect(save).toHaveBeenCalledOnce();
});

test("progress arrives before completion and client disconnect releases the pending reader", async () => {
  const cancel = vi.fn();
  const requestId = id(),
    runId = id();
  const body = new ReadableStream({
    start(c) {
      c.enqueue(
        new TextEncoder().encode(`data: ${JSON.stringify(start(runId))}\n\n`),
      );
    },
    cancel,
  });
  vi.stubGlobal(
    "fetch",
    async () =>
      new Response(body, { headers: { "content-type": "text/event-stream" } }),
  );
  const reader = (await send(requestId)).body?.getReader();
  if (!reader) throw Error("Missing live response");
  const first = await reader.read();
  expect(JSON.parse(new TextDecoder().decode(first.value))).toEqual({
    kind: "started",
    runId,
    requestId,
  });
  await reader.cancel();
  await vi.waitFor(() => expect(cancel).toHaveBeenCalledOnce());
  expect((await send(requestId)).status).toBe(409);
});

test("the larger campus feed fits the progress stream and reopens all 48 decisions", async () => {
  const runId = id();
  const caseId = "multiple-match";
  const final = await end(runId, caseId);
  const data =
    [
      start(runId),
      step("Normalize", 1, { rows: final.outputs.result.records }),
      step("Merge", 2, { records: final.outputs.result.records }),
      step("Score", 3, { scored: final.outputs.result.shortlist }),
      step("Rank", 4, { shortlist: final.outputs.result.shortlist }),
      step("Output", 5, final.outputs),
      final,
    ]
      .map((frame) => `data: ${JSON.stringify(frame)}\n\n`)
      .join("") + "data: [DONE]\n\n";
  expect(data.length).toBeGreaterThan(262144);
  vi.stubGlobal(
    "fetch",
    async () =>
      new Response(data, { headers: { "content-type": "text/event-stream" } }),
  );
  const requestId = id();
  const events = await lines(await send(requestId, caseId));
  expect(events.at(-1)?.kind).toBe("completed");
  expect((await new Store(db).get(owner, runId))?.records).toHaveLength(48);
});
