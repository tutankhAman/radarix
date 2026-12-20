import { expect, test } from "vitest";
import { events } from "../../src/stream";
import { fixture } from "../../workflows/nodes/echo";

const start = { object: "run.started", id: crypto.randomUUID() };
const step = {
  object: "step.completed",
  status: "succeeded",
  index: 1,
  title: "private",
  outputs: { secret: true },
};
const end = {
  ...start,
  object: "run.completed",
  status: "succeeded",
  outputs: fixture,
};
const done = "[DONE]";
async function collect(...frames: unknown[]) {
  const text = frames
    .map(
      (f) => `: ping\r\ndata: ${f === done ? done : JSON.stringify(f)}\r\n\r\n`,
    )
    .join("");
  const body = new ReadableStream({
    start(c) {
      for (const b of new TextEncoder().encode(text))
        c.enqueue(Uint8Array.of(b));
      c.close();
    },
  });
  const result = [];
  for await (const item of events(body)) result.push(item);
  return result;
}
test("split CRLF frames expose only confirmed progress and one result", async () => {
  expect(await collect(start, start, step, step, end, end, done)).toEqual([
    { kind: "started", id: start.id },
    { kind: "step", index: 1, status: "completed" },
    { kind: "completed", outputs: fixture },
  ]);
});
test.each([
  [done],
  [start, end],
  [start, done],
  [start, { object: "error" }, end, done],
  [start, end, { object: "error" }, done],
  [start, { ...end, id: crypto.randomUUID() }, done],
  [start, { ...end, status: "failed" }, done],
  [start, { ...end, outputs: { ids: [] } }, done],
  [start, { ...step, status: "failed" }, end, done],
])("fails closed %#", async (...frames) => {
  await expect(collect(...frames)).rejects.toThrow();
});
test("stale step starts never undo completion", async () => {
  expect(
    await collect(start, step, { object: "step.started", index: 1 }, end, done),
  ).toEqual(await collect(start, step, end, done));
});

test("returns measured service time and strips private run metadata", async () => {
  const result = await collect(
    start,
    { ...end, elapsed_seconds: 0.125, variables: { token: "private" } },
    done,
  );
  expect(result.at(-1)).toEqual({
    kind: "completed",
    outputs: fixture,
    serviceMs: 125,
  });
});
test.each([-1, "2", null])(
  "rejects invalid elapsed_seconds %j",
  async (value) => {
    await expect(
      collect(start, { ...end, elapsed_seconds: value }, done),
    ).rejects.toThrow();
  },
);
test("published completions use an empty error string", async () => {
  expect(await collect(start, { ...end, error: "" }, done)).toEqual(
    await collect(start, end, done),
  );
  await expect(
    collect(start, { ...end, error: "upstream failure" }, done),
  ).rejects.toThrow();
});
