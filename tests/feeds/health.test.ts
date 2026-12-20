import { expect, test } from "vitest";
import { main as context } from "../../workflows/nodes/context";
import { main } from "../../workflows/nodes/health";

test("case selection never accepts a user URL", () => {
  expect(() => context({ caseId: "https://example.org" })).toThrow();
  expect(context({ caseId: "feed-b-down" })).toMatchObject({
    urlB: "https://sprout-radar-probe.tutankhaman.workers.dev/api/feeds/feed-b-down/B",
  });
});
const empty = {
  statusA: 200,
  bodyA: '{"jobs":[]}',
  statusB: 200,
  bodyB: '{"listings":[]}',
};
test("empty envelopes succeed", () =>
  expect(main(empty)).toMatchObject({
    status: "complete",
    feedErrors: [],
    batches: [{ rows: [] }, { rows: [] }],
  }));
test("malformed envelopes are distinct from a timeout or a server failure", () => {
  for (const bodyA of ["{", "null", '{"listings":[]}', '{"jobs":{}}']) {
    const result = main({ ...empty, bodyA });
    expect(result).toMatchObject({
      status: "partial",
      feedErrors: [{ feed: "A", kind: "payload", retries: 0 }],
      batches: [{ feed: "B" }],
    });
  }
  const result = main({
    errorA: "TimeoutError",
    retriesA: 1,
    retriesB: 1,
    statusB: 503,
    bodyB: "private",
  });
  expect(result).toMatchObject({
    status: "unavailable",
    batches: [],
    feedErrors: [
      { kind: "timeout", retries: 1 },
      { kind: "http", retries: 1 },
    ],
  });
  expect(JSON.stringify(result)).not.toContain("private");
});
test("Xpectrum's exhausted-request fallback is a transport failure, never an empty feed", () => {
  const result = main({
    ...empty,
    statusB: 0,
    bodyB: "sprout-request-exhausted",
  });
  expect(result).toMatchObject({
    status: "partial",
    feedErrors: [{ feed: "B", kind: "transport", retries: 1 }],
    batches: [{ feed: "A", rows: [] }],
  });
});

test("reject excessive nesting before evidence serialization while retaining the healthy source", () => {
  const nested = (levels: number) =>
    '{"jobs":[{"extra":' +
    "[".repeat(levels) +
    "0" +
    "]".repeat(levels) +
    "}]}";
  const inspect = (levels: number) =>
    main({
      statusA: 200,
      bodyA: nested(levels),
      statusB: 200,
      bodyB: '{"listings":[{"key":"safe"}]}',
    });
  expect(inspect(8).status).toBe("complete");
  const result = inspect(4000);
  expect(result.status).toBe("partial");
  expect(result.feedErrors).toMatchObject([{ feed: "A", kind: "payload" }]);
  expect(result.batches).toEqual([{ feed: "B", rows: [{ key: "safe" }] }]);
});
test("a deeply nested row cannot hide a valid sibling in the same snapshot", () => {
  const data = main({
    ...empty,
    bodyA:
      '{"jobs":[{"id":"ok"},{"id":"bad","extra":' +
      "[".repeat(4000) +
      "0" +
      "]".repeat(4000) +
      "}]}",
  });
  expect(data.batches[0]).toEqual({
    feed: "A",
    rows: [{ id: "ok" }, { id: "bad", invalidEvidence: true }],
  });
  expect(() => JSON.stringify(data)).not.toThrow();
});
