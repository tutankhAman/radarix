import { expect, it } from "vitest";
import { prove } from "../../src/context-war/proof";
import type { Clause, Fact, RecordInfo } from "../../src/context-war/types";

function record(id: string, fields: Partial<RecordInfo>): RecordInfo {
  return {
    id,
    kind: "official",
    facts: [],
    clauses: [],
    supersedes: [],
    quote: id,
    reason: id,
    ...fields,
  };
}
function review(...records: RecordInfo[]) {
  return prove({
    records,
    packet: {
      case_id: "case",
      question: "Does Asha qualify?",
      documents: records.map(({ id }) => ({ id, text: id })),
    },
  });
}
function grade(id: string, value: Fact["value"]) {
  return record(id, { facts: [{ key: "cgpa", value }] });
}
const cgpa: Clause = { key: "cgpa", value: 7, label: "CGPA", op: ">=" };
const clear: Clause = {
  key: "backlogs",
  value: 0,
  label: "Active backlogs",
  op: "<=",
};
const policy = record("D1", { kind: "final", clauses: [cgpa, clear] });
const pass = grade("D3", 7);
const clean = record("D5", { facts: [{ key: "backlogs", value: 0 }] });
const draft = record("D2", {
  kind: "draft",
  clauses: [{ ...cgpa, value: 7.5 }],
});
it("proves eligibility at inclusive boundaries, ignoring a stricter draft", () => {
  expect(review(policy, draft, pass, clean)).toMatchObject({
    case_id: "case",
    decision: "eligible",
    evidence: ["D1", "D3", "D5"],
  });
});
it("prefers one failing grade even if the backlog count is missing", () => {
  expect(review(policy, grade("D3", 6.9))).toMatchObject({
    decision: "ineligible",
    evidence: ["D1", "D3"],
  });
});
it("distinguishes silence from an explicit pending grade", () => {
  expect(review(policy, clean)).toMatchObject({
    decision: "insufficient_info",
    evidence: ["D1"],
  });
  expect(review(policy, clean, grade("D3", null))).toMatchObject({
    decision: "insufficient_info",
    evidence: ["D1", "D3"],
  });
});
it("requires the final policy", () => {
  expect(review(draft, pass, clean)).toMatchObject({
    decision: "insufficient_info",
    evidence: ["D2"],
  });
});

it("counts a conflict only when the verdict changes", () => {
  expect(review(policy, clean, pass, grade("D4", 7.6))).toMatchObject({
    decision: "eligible",
    evidence: ["D1", "D3", "D5"],
  });
  expect(review(policy, clean, grade("D3", 6), grade("D4", 6.9))).toMatchObject(
    { decision: "ineligible", evidence: ["D1", "D3"] },
  );
  expect(review(policy, clean, pass, grade("D4", 6.9))).toMatchObject({
    decision: "insufficient_info",
    evidence: ["D1", "D3", "D4"],
  });
});
it("replaces only the corrected fact and preserves unrelated facts", () => {
  const card = record("D3", { facts: [...pass.facts, ...clean.facts] });
  const low = { ...grade("D6", 6), kind: "correction" as const };
  const high = {
    ...grade("D7", 8),
    kind: "correction" as const,
    supersedes: ["D6"],
  };
  expect(review(policy, card, low)).toMatchObject({
    decision: "ineligible",
    evidence: ["D1", "D6"],
  });
  expect(review(policy, card, low, high)).toMatchObject({
    decision: "eligible",
    evidence: ["D1", "D7", "D3"],
  });
});
it("cites an amendment only when its clause is needed for the proof", () => {
  const notice = record("D6", {
    kind: "amendment",
    clauses: [{ ...cgpa, value: 8 }],
  });
  expect(review(policy, clean, pass, notice)).toMatchObject({
    decision: "ineligible",
    evidence: ["D1", "D6", "D3"],
  });
  const failure = record("D7", { facts: [{ key: "backlogs", value: 1 }] });
  expect(review(policy, failure, pass, notice)).toMatchObject({
    decision: "ineligible",
    evidence: ["D1", "D7"],
  });
});
it("uses the smallest valid gap proof", () => {
  expect(review(policy, pass, grade("D4", 6))).toMatchObject({
    decision: "insufficient_info",
    evidence: ["D1"],
  });
});
it("finds a shorter joint proof and shows the chosen values in the inspection view", () => {
  const combined = record("Z", {
    facts: [...clean.facts, ...grade("Z", 8.2).facts],
  });
  for (const packet of [
    [policy, pass, clean, combined],
    [combined, policy, clean, pass],
  ]) {
    const result = review(...packet);
    expect(result.evidence).toEqual(["D1", "Z"]);
    expect(result.checks[0]?.detail).toContain("8.2");
    expect(result.checks[1]?.ids).toEqual(["D1", "Z"]);
  }
});
const keys = ["a", "b", "c", "d", "e", "f"];
const largePolicy = record("P", {
  kind: "final",
  clauses: keys.map((key) => ({ ...cgpa, key })),
});
function facts(id: string, labels: string) {
  return record(id, { facts: [...labels].map((key) => ({ key, value: 7 })) });
}
it("can reject a greedy selection covering the most clauses", () => {
  expect(
    review(
      largePolicy,
      facts("A", "abcd"),
      facts("B", "abe"),
      facts("C", "cdf"),
    ),
  ).toMatchObject({ decision: "eligible", evidence: ["P", "B", "C"] });
});
it("flags a packet with no possible five-record proof for review", () => {
  expect(review(largePolicy, ...keys.map((k) => facts(k, k)))).toMatchObject({
    decision: "insufficient_info",
    evidence: ["P"],
  });
});
