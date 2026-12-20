import { expect, test } from "vitest";
import { extract } from "../../src/context-war/extract";

function one(text: string) {
  return extract({
    case_id: "n",
    question: "Does Asha qualify for Nexa?",
    documents: [{ id: "n", text }],
  }).records[0];
}
test.each([
  ["CGPA 7.0 or above", ">="],
  ["CGPA must be 7.0 and higher", ">="],
  ["CGPA must not be below 7", ">="],
  ["CGPA no lower than 7", ">="],
  ["CGPA greater than or equal to 7", ">="],
  ["CGPA strictly above 7", ">"],
  ["CGPA over 7", ">"],
  ["CGPA of exactly 7", "="],
])("reads inclusive and strict boundaries for %s", (piece, op) => {
  expect(one(`Nexa policy (final): ${piece}`)?.clauses).toMatchObject([
    { key: "cgpa", op, value: 7 },
  ]);
});
test.each([
  ["CGPA at least 7 with zero active backlogs", 0],
  ["7.0 CGPA + no pending backlogs", 0],
  ["CGPA >=7 / active backlogs <= 1", 1],
  ["CGPA ≥ 7; backlogs must not exceed one", 1],
  ["CGPA >=7. No more than two standing arrears.", 2],
  ["CGPA must be at least 7.0 along with at most 1 active backlog.", 1],
  ["CGPA 7.0 and backlog-free", 0],
  ["CGPA 7.0. Active backlogs are prohibited.", 0],
])("separates nearby thresholds for %s", (piece, limit) => {
  expect(one(`Nexa policy (final): ${piece}`)?.clauses).toMatchObject([
    { key: "cgpa", op: ">=", value: 7 },
    { key: "backlogs", op: "<=", value: limit },
  ]);
});
test.each([
  "Semester 6 CGPA 7.4/10.",
  "As of 2026-12-15 CGPA 7.4.",
  "CGPA was 6.9, corrected to 7.4.",
  "CGPA changed from 6.9 to 7.4.",
  "CGPA 6.9; now 7.4.",
  "Replace 6.9 with 7.4 for CGPA.",
  "CGPA 7.4, not 6.9.",
  "CGPA: 7.4/10 (previously 6.9).",
])("extracts current grade from %s", (piece) => {
  expect(one(`Official correction for Asha: ${piece}`)?.facts).toEqual([
    { key: "cgpa", value: 7.4 },
  ]);
});
test.each([
  ["all backlogs cleared", 0],
  ["active backlog: none", 0],
  ["one active backlog (previously two)", 1],
  ["there is an active backlog", 1],
  ["backlog status not available", null],
  ["one backlog cleared, zero active backlogs", 0],
  ["two backlogs in the past, both cleared", 0],
  ["no information on active backlogs", null],
  ["backlogs revised from two to zero", 0],
  ["backlog added. Active backlogs: 1.", 1],
])("records current active count from %s", (piece, count) => {
  expect(one(`Exam cell record for Asha: ${piece}`)?.facts).toEqual([
    { key: "backlogs", value: count },
  ]);
});
