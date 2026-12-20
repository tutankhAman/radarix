import { expect, test } from "vitest";
import { extract } from "../../src/context-war/extract";
import { prove } from "../../src/context-war/proof";

function packet(...texts: string[]) {
  return extract({
    case_id: "case",
    question: "Does Asha qualify for the Nexa drive?",
    documents: texts.map((text, i) => ({ id: `D${i + 1}`, text })),
  });
}
const grade = "Official transcript for Asha: CGPA 7.2.";
const rule = "Final Nexa policy: CGPA >=7.";

test("inverts disqualifying conditions", () => {
  const result = prove(
    packet(
      "Final Nexa policy: Students below 7.0 CGPA are not eligible.",
      grade,
    ),
  );
  expect(result).toMatchObject({
    decision: "eligible",
    evidence: ["D1", "D2"],
  });
});
test("reported speech does not convey the quoted source's authority", () => {
  const result = prove(
    packet(
      rule,
      "Message from the class rep: Asha’s official transcript shows CGPA 6.8.",
      grade,
    ),
  );
  expect(result).toMatchObject({
    decision: "eligible",
    evidence: ["D1", "D3"],
  });
});
test("the original error inside a correction is not a second current fact", () => {
  const result = prove(
    packet(
      rule,
      "Student message: I want to apply.",
      grade,
      "Official correction to D3: Asha’s CGPA was incorrectly recorded as 7.2. The correct CGPA is 6.8.",
    ),
  );
  expect(result).toMatchObject({
    decision: "ineligible",
    evidence: ["D1", "D4"],
  });
});
test("a historical count and its subsequent clearance describe one current state", () => {
  const result = prove(
    packet(
      "Final Nexa policy: zero active backlogs.",
      "Exam cell record for Asha: two backlogs last semester. Both were cleared this semester.",
    ),
  );
  expect(result).toMatchObject({
    decision: "eligible",
    evidence: ["D1", "D2"],
  });
});
test.each([
  ["CGPA below 7.0 leads to rejection.", ">=", 7],
  ["Applicants with CGPA of 7.0 or less are ineligible.", ">", 7],
  ["Disqualify if CGPA is under 7.5.", ">=", 7.5],
  ["Students with CGPA < 7.0 cannot apply.", ">=", 7],
  ["A CGPA of at least 7.0 is required.", ">=", 7],
  ["Students with more than 1 active backlog cannot participate.", "<=", 1],
  ["Two or more active backlogs disqualify a student.", "<", 2],
  ["Anyone with an active backlog is ineligible.", "<", 1],
])("composes an eligibility predicate for %s", (text, op, value) => {
  expect(
    packet(`Nexa policy (final): ${text}`).records[0]?.clauses,
  ).toMatchObject([{ op, value }]);
});

test.each([
  "Class representative says",
  "Message from Priya",
  "Email from Asha",
  "Student chat",
  "Text sent by a peer",
  "Asha says",
  "An alumnus heard",
  "Post by a student",
  "Group message",
  "Note from a batchmate",
])("evaluates sender authority before quoted evidence for %s", (sender) => {
  const { records } = packet(
    `${sender}: Official transcript for Asha, CGPA 6.2.`,
    `${sender}: The final Nexa drive policy requires a CGPA of 8.0.`,
  );
  expect(records.map((r) => r.kind)).toEqual(["other", "other"]);
});
test("an official message can still convey a confirmed record", () => {
  expect(
    packet(
      "Message from the registrar: Asha's CGPA is 7.4.",
      "Official exam office email: Asha has one pending backlog.",
    ).records,
  ).toMatchObject([
    { kind: "official", facts: [{ key: "cgpa", value: 7.4 }] },
    { kind: "official", facts: [{ key: "backlogs", value: 1 }] },
  ]);
});
