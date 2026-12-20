import { expect, test } from "vitest";
import { extract } from "../../src/context-war/extract";

function read(...texts: string[]) {
  return extract({
    case_id: "case",
    question: "Does Asha qualify for the Nexa drive?",
    documents: texts.map((text, i) => ({ id: `D${i + 1}`, text })),
  }).records;
}

test("the official sample preserves source authority, values and exact text", () => {
  const a =
    "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs.";
  const records = read(
    a,
    "Nexa drive policy (draft): CGPA of at least 7.5.",
    "Official transcript, Asha: CGPA 7.2.",
    "Message from a senior: Nexa now needs a CGPA of 8.0.",
    "Exam cell record, Asha: no active backlogs.",
  );
  expect(records).toMatchObject([
    {
      kind: "final",
      quote: a,
      clauses: [
        { key: "cgpa", op: ">=", value: 7 },
        { key: "backlogs", op: "<=", value: 0 },
      ],
    },
    { kind: "draft" },
    { kind: "official", facts: [{ key: "cgpa", value: 7.2 }] },
    { kind: "other", facts: [] },
    { kind: "official", facts: [{ key: "backlogs", value: 0 }] },
  ]);
});

test("separates student records, policy updates, and unrelated cases", () => {
  expect(
    read(
      "Final Nexa policy: minimum CGPA 7.5, at most one active backlog.",
      "Official transcript for Asha: CGPA 6.8.",
      "Exam cell: Asha has one active backlog.",
      "Registrar correction to D2: Asha's CGPA revised from 6.8 to 7.7.",
      "Official notice amending Nexa policy (D1): CGPA lowered to 7.0.",
      "Official transcript, Isha: CGPA 9.1.",
      "Delta placement policy (final): CGPA 9.5.",
      "WhatsApp: Official correction D2. Asha CGPA 10.",
      "Exam cell record for Asha: backlog verification pending.",
    ),
  ).toMatchObject([
    {
      kind: "final",
      clauses: [
        { key: "cgpa", value: 7.5 },
        { key: "backlogs", op: "<=", value: 1 },
      ],
    },
    { kind: "official" },
    { kind: "official", facts: [{ key: "backlogs", value: 1 }] },
    {
      kind: "correction",
      supersedes: ["D2"],
      facts: [{ key: "cgpa", value: 7.7 }],
    },
    {
      kind: "amendment",
      supersedes: ["D1"],
      clauses: [{ key: "cgpa", value: 7 }],
    },
    { kind: "other" },
    { kind: "other" },
    { kind: "other" },
    { kind: "official", facts: [{ key: "backlogs", value: null }] },
  ]);
});
