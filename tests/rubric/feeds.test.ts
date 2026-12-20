import { expect, test } from "vitest";
import { inspectFeeds } from "../../scripts/inspect-feeds";
import worker from "../../src/worker";

function run(id: string) {
  return inspectFeeds(id, async (url, options) =>
    worker.fetch(new Request(url, options), {}),
  );
}
const expected = [
  [
    "A-101",
    "NS-17",
    "Northstar Labs",
    "Platform Engineering Intern",
    "internship",
    22,
    "2027",
    "https://northstar.example/jobs/NS-17?utm_source=campus",
  ],
  [
    "B-201",
    "NS-17",
    "Northstar Labs",
    "Platform Engineering Internship",
    "internship",
    22,
    "2027",
    "https://community.example/opportunities/B-201",
  ],
  [
    "A-102",
    "RM-1",
    "Rivermark",
    "Data Fellowship",
    "fellowship",
    17,
    "2027",
    "https://rivermark.example/data",
  ],
  [
    "A-103",
    "KS-8",
    "Kite Systems",
    "Backend Internship",
    "internship",
    23,
    "2028",
    "https://kite.example/jobs/KS-8",
  ],
  [
    "B-202",
    null,
    "Fieldwork Studio",
    "Design Internship",
    "internship",
    24,
    null,
    "https://community.example/opportunities/B-202",
  ],
] as const;
test.each(expected)(
  "[fields] source fields · %s",
  async (sourceId, roleId, organizer, title, type, day, eligibility, sourceUrl) => {
    const { records } = await run("morning-five");
    const matching = records
      .flatMap((r) => r.members)
      .filter((r) => r.sourceId === sourceId);
    expect(matching).toHaveLength(1);
    expect(matching[0]).toMatchObject({
      roleId,
      organizer,
      title,
      type,
      eligibility,
      sourceUrl,
    });
    expect(Date.parse(matching[0]?.deadline ?? "")).toBe(
      Date.UTC(2026, 11, day, 12, 30),
    );
  },
);
test("[duplicates] duplicate · NS-17", async () => {
  const result = await run("morning-five");
  expect(result).toMatchObject({
    inputCount: 5,
    distinctCount: 4,
    merged: [{ canonicalId: "A:A-101", key: "B:B-201", reason: "roleId" }],
  });
  expect(result.records.find((r) => r.canonicalId === "A:A-101")).toMatchObject(
    {
      selection: "source priority",
      chosen: { sourceUrl: expected[0][7] },
      reviewRequired: false,
    },
  );
});
test.each([
  ["feed-a-down", "partial", ["A"], ["B-201", "B-202"]],
  ["feed-b-down", "partial", ["B"], ["A-101", "A-102", "A-103"]],
  ["both-down", "unavailable", ["A", "B"], []],
  ["empty", "complete", [], []],
] as const)(
  "[availability:%s] source status",
  async (id, status, errors, ids) => {
    const result = await run(id);
    expect(result.status).toBe(status);
    expect(result.feedErrors.map((e) => e.feed)).toEqual(errors);
    expect(result.records.map((r) => r.chosen.sourceId).sort()).toEqual(ids);
    expect(result.inputCount).toBe(ids.length);
    expect(result.merged).toEqual([]);
  },
);

test.each([
  ["timeout", 1],
  ["payload", 0],
] as const)("[availability:%s] source status", async (kind, retries) => {
  let attempts = 0;
  const result = await inspectFeeds("morning-five", async (url, options) => {
    if (url.endsWith("/A")) return worker.fetch(new Request(url, options), {});
    attempts++;
    if (kind === "timeout") throw new DOMException("timeout", "TimeoutError");
    return new Response("{");
  });
  expect(attempts).toBe(retries + 1);
  expect(result.status).toBe("partial");
  expect(result.feedErrors).toMatchObject([{ feed: "B", kind, retries }]);
  expect(result.records.map((row) => row.chosen.sourceId).sort()).toEqual([
    "A-101",
    "A-102",
    "A-103",
  ]);
});
