import { expect, test } from "vitest";
import { inspectFeeds } from "../../scripts/inspect-feeds";
import worker from "../../src/worker";

test.each([
  ["morning-five", "complete", 5, 4, 2],
  ["feed-b-down", "partial", 3, 3, 3],
  ["both-down", "unavailable", 0, 0, 4],
  ["empty", "complete", 0, 0, 2],
] as const)(
  "worker and workflow functions for %s",
  async (caseId, status, inputs, distinct, calls) => {
    const requests: string[] = [];
    const result = await inspectFeeds(caseId, async (url, options) => {
      requests.push(url);
      expect(options.signal).toBeDefined();
      return worker.fetch(new Request(url, options), {});
    });
    expect(requests).toHaveLength(calls);
    expect(result).toMatchObject({
      status,
      inputCount: inputs,
      distinctCount: distinct,
    });
    if (status === "unavailable") {
      expect(result.feedErrors.map((e) => e.feed)).toEqual(["A", "B"]);
      expect(result.records).toEqual([]);
    }
    if (status === "partial")
      expect(result.feedErrors).toMatchObject([
        { feed: "B", kind: "http", retries: 1 },
      ]);
  },
);
test("a transient timeout recovers once while a malformed response is never retried", async () => {
  const calls: string[] = [];
  const result = await inspectFeeds("morning-five", async (url) => {
    calls.push(url);
    if (url.endsWith("/B")) return new Response("broken");
    if (calls.filter((c) => c === url).length === 1)
      throw new DOMException("timeout", "TimeoutError");
    return Response.json({ jobs: [] });
  });
  expect(calls).toHaveLength(3);
  expect(result).toMatchObject({
    status: "partial",
    sources: [{ feed: "A", count: 0 }],
    feedErrors: [{ feed: "B", kind: "payload", retries: 0 }],
  });
});

test("permanent errors stop once and malformed retries retain attempt counts", async () => {
  const calls = { A: 0, B: 0 };
  const result = await inspectFeeds("morning-five", async (url) => {
    if (url.endsWith("/A")) {
      calls.A++;
      return new Response(null, { status: 400 });
    }
    calls.B++;
    return calls.B === 1
      ? new Response(null, { status: 503 })
      : new Response("bad");
  });
  expect(calls).toEqual({ A: 1, B: 2 });
  expect(result.feedErrors).toMatchObject([
    { kind: "http", retries: 0 },
    { kind: "payload", retries: 1 },
  ]);
});
