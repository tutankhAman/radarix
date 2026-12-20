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
