import { expect, test } from "vitest";
import { measure, passes } from "../../src/measurement";
import { fixture } from "../../workflows/nodes/echo";

const id = crypto.randomUUID();
const start = { kind: "started", id };
const completion = { kind: "completed", outputs: fixture, serviceMs: 130 };
const stream = (...events: unknown[]) =>
  `${events.map((event) => JSON.stringify(event)).join("\n")}\n`;

test("two distinct runs must return timed evidence within twenty seconds", () => {
  const first = measure(stream(start, completion), 20000);
  const second = measure(
    stream({ ...start, id: crypto.randomUUID() }, completion),
    32,
  );
  const slow = measure(
    stream({ ...start, id: crypto.randomUUID() }, completion),
    20001,
  );
  expect(passes([first, first, slow])).toBe(false);
  expect(passes([first, second, slow])).toBe(true);
  expect(passes([first, second])).toBe(false);
  expect(passes([first, slow, { kind: "failed" }])).toBe(false);
});
test.each([
  stream(start, { ...completion, serviceMs: undefined }),
  stream(start, { ...completion, outputs: { ...fixture, ids: [] } }),
  stream(start, { ...completion, secret: "private" }),
  stream(start, completion, start),
  stream(start, completion).trimEnd(),
  stream(completion),
  stream(start, { kind: "interrupted" }),
])("invalid evidence cannot count as a timed success %#", (text) => {
  expect(measure(text, 100)).toEqual({ kind: "failed" });
});
