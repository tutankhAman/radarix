import { expect, test } from "vitest";
import { main as date } from "../../workflows/nodes/deadline";
import { main as check } from "../../workflows/nodes/eligibility";
import { main as merge } from "../../workflows/nodes/merge";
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
test("[duplicates] duplicate · URL and field matches preserve evidence", () => {
  for (const reason of ["url", "fields"] as const) {
    const input = sample();
    const winner = input.decisions.find((d) => d.state === "eligible");
    if (!winner) throw Error("missing fixture");
    const { chosen, members } = winner.group;
    for (const member of members) {
      member.roleId = null;
      member.title = chosen.title;
      member.location = "Pune";
      if (reason === "url") member.canonicalUrl = chosen.canonicalUrl;
    }
    const joined = merge({
      rows: input.decisions.flatMap((d) => d.group.members),
    });
    const { decisions } = check({
      ...date({ ...joined, referenceTime: input.referenceTime }),
      profileId: input.profileId,
    });
    const records = main({
      ...input,
      rows: joined.records.flatMap((group) => group.members),
      merged: joined.merged,
      decisions,
      shortlist: rank(score({ decisions })).shortlist,
    }).result.records;
    expect(records.find((r) => r.action === "merged")?.evidence[0]?.field).toBe(
      reason,
    );
  }
});
test("[ranking] rank · equal source IDs use a stable feed-qualified key", () => {
  const [winner] = sample().shortlist;
  if (!winner) throw Error("Missing winner");
  const other = { ...winner, key: "B:A-101" };
  expect(rank({ scored: [other, winner] }).shortlist).toEqual([winner, other]);
});
test("[ranking] rank · incomplete eligible input fails before scoring", () => {
  const { decisions } = sample();
  for (const d of decisions) d.group.chosen.sourceUrl = null;
  expect(() => score({ decisions })).toThrow();
});

test("[duplicates] duplicate · reject a fabricated match reason even with the right IDs", () => {
  const input = sample();
  for (const link of input.merged) link.reason = "fields";
  expect(() => main(input)).toThrow();
});
test("[duplicates] duplicate · detect a hidden conflict in a secondary source", () => {
  const input = structuredClone(sample());
  const mirror = input.decisions
    .flatMap((d) => d.group.members)
    .find((row) => row.sourceId === "B-201");
  if (!mirror) throw Error("Expected mirror");
  mirror.eligibility = "Class of 2028";
  expect(() => main(input)).toThrow();
});
test("decisions cannot replace a normalized source with a consistently rescored substitute", () => {
  const input = structuredClone(sample());
  const winner = input.decisions.find((d) => d.state === "eligible");
  if (!winner) throw Error("Expected winner");
  winner.group.chosen.sourceUrl = "https://elsewhere.example";
  input.shortlist = rank(score(input)).shortlist;
  expect(() => main(input)).toThrow();
});
