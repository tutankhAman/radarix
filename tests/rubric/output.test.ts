import { expect, test } from "vitest";
import { main } from "../../workflows/nodes/output";
import { main as rank } from "../../workflows/nodes/rank";
import { main as score } from "../../workflows/nodes/score";
import { sample } from "./sample";

test("every input has a single terminal decision, including the mirror and held records", () => {
  const { result } = main(sample());
  expect(result.records).toHaveLength(5);
  expect(result.shortlist.map((s) => s.sourceId)).toEqual(["A-101"]);
  expect(result.reviewQueue).toMatchObject([
    {
      sourceId: "B-202",
      fitScore: null,
      question: "Which graduation years can apply?",
    },
  ]);
  expect(result.omissions).toHaveLength(4);
  expect(result.records.find((r) => r.sourceId === "B-201")).toMatchObject({
    action: "merged",
    canonicalId: "A:A-101",
    fitScore: null,
  });
  expect(result.records.find((r) => r.sourceId === "A-102")).toMatchObject({
    reasonCode: "EXPIRED",
  });
  expect(result.records.find((r) => r.sourceId === "A-103")).toMatchObject({
    reasonCode: "INELIGIBLE",
  });
});
test("reconciliation rejects a missing or duplicated decision, invalid link and altered score", () => {
  const input = sample();
  const [winner] = input.shortlist;
  if (!winner) throw Error("Missing winner");
  for (const shortlist of [
    [],
    [winner, winner],
    [{ ...winner, fitScore: 51 }],
    [{ ...winner, sourceUrl: "https://elsewhere.example" }],
  ]) {
    expect(() => main({ ...input, shortlist })).toThrow();
  }
  expect(() => main({ ...input, merged: [] })).toThrow();
  expect(() => main({ ...input, inputCount: 6 })).toThrow();
  expect(() => main({ ...input, status: "unavailable" })).toThrow();
});
test("decisions must match the bound profile and original deadline", () => {
  const input = sample();
  expect(() => main({ ...input, caseId: "class-2028" })).toThrow();
  const expired = input.decisions.find(
    (d) => d.state === "excluded" && d.reasonCode === "EXPIRED",
  );
  if (!expired) throw Error("Expected expired record");
  expired.group.chosen.deadline = "2027-01-01T00:00:00Z";
  expect(() => main(input)).toThrow();
});
test("object property order cannot change validation", () => {
  const input = sample();
  for (const item of input.shortlist)
    item.contributions = item.contributions.map(({ points, reason, rule }) => ({
      points,
      reason,
      rule,
    }));
  expect(main(input).result.shortlist).toHaveLength(1);
});
test("even a consistently reranked expired row cannot publish", () => {
  const input = sample();
  input.decisions = input.decisions.map((d) =>
    d.state === "excluded" && d.reasonCode === "EXPIRED"
      ? {
          state: "eligible" as const,
          year: 2027,
          group: d.group,
          evidence: d.evidence,
        }
      : d,
  );
  input.shortlist = rank(score(input)).shortlist;
  expect(() => main(input)).toThrow();
});
