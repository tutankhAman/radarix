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

test("branch lists and year of graduation map to canonical student attributes", () => {
  expect(
    read(
      "Nexa final policy: 2027 batch only. Branches allowed: CSE, IT and ECE. CGPA ≥ 7.5.",
      "Registrar, Asha: graduating class of 2027, Computer Science and Engineering.",
      "Official amendment to Nexa drive: only CSE and Information Technology.",
      "Official correction for Asha: branch changed from ECE to CSE.",
      "Nexa final criteria: open to all branches except Mechanical and Civil.",
    ),
  ).toMatchObject([
    {
      clauses: expect.arrayContaining([
        {
          key: "branch",
          label: "Branch",
          op: "in",
          value: ["CSE", "IT", "ECE"],
        },
        expect.objectContaining({ key: "batch", value: 2027, op: "=" }),
        expect.objectContaining({ key: "cgpa", value: 7.5 }),
      ]),
    },
    {
      facts: expect.arrayContaining([
        { key: "batch", value: 2027 },
        { key: "branch", value: "CSE" },
      ]),
    },
    {
      kind: "amendment",
      clauses: [{ key: "branch", op: "in", value: ["CSE", "IT"] }],
    },
    { facts: [{ key: "branch", value: "CSE" }] },
    { clauses: [{ key: "branch", op: "not_in", value: ["ME", "CE"] }] },
  ]);
});

test("separates school marks, attendance, aggregate and education gaps", () => {
  expect(
    read(
      "Nexa final policy: minimum 60% in 10th and 12th, aggregate above 75%, attendance at least 80%, no education gap.",
      "Official Asha marksheet: Class X: 81%, Class XII: 72%, aggregate: 76.5%.",
      "Registrar, Asha: attendance 85%, gap of 1 year.",
      "Official Asha academic record: tenth 65%, twelfth 59%.",
    ),
  ).toMatchObject([
    {
      clauses: [
        { key: "tenth", value: 60, op: ">=" },
        { key: "twelfth", value: 60, op: ">=" },
        { key: "percentage", value: 75, op: ">" },
        { key: "attendance", value: 80, op: ">=" },
        { key: "gaps", value: 0, op: "<=" },
      ],
    },
    {
      facts: [
        { key: "tenth", value: 81 },
        { key: "twelfth", value: 72 },
        { key: "percentage", value: 76.5 },
      ],
    },
    {
      facts: [
        { key: "attendance", value: 85 },
        { key: "gaps", value: 1 },
      ],
    },
    {
      facts: [
        { key: "tenth", value: 65 },
        { key: "twelfth", value: 59 },
      ],
    },
  ]);
});

test("counts active backlogs separately from historic ones and result availability", () => {
  expect(
    read(
      "Nexa final policy: CGPA > 7.0. No pending arrears permitted.",
      "Exam cell, Asha: 2 past backlogs cleared. Active backlogs: 0.",
      "Registrar, Asha: one pending backlog.",
      "Exam cell, Asha: result pending.",
      "Nexa final policy: CGPA at least 7.5 and internship certificate required.",
    ),
  ).toMatchObject([
    {
      clauses: [
        { key: "cgpa", op: ">", value: 7 },
        { key: "backlogs", op: "<=", value: 0 },
      ],
    },
    { facts: [{ key: "backlogs", value: 0 }] },
    { facts: [{ key: "backlogs", value: 1 }] },
    { facts: [{ key: "cgpa", value: null }] },
    { clauses: [{ key: "cgpa", value: 7.5 }, { key: "unknown" }] },
  ]);
});

test("plain numeric ids never delete numbers from the sample or other facts", () => {
  const records = extract({
    case_id: "demo",
    question: "Does Asha qualify for the Nexa drive?",
    documents: [
      { id: "rule", text: "Nexa final policy: CGPA >= 7.0." },
      { id: "student", text: "Official Asha transcript: CGPA 7.2." },
      {
        id: "fix",
        text: "Official correction for Asha to record 4: CGPA revised from 7.2 to 7.4.",
      },
      ...Array.from({ length: 25 }, (_, i) => ({
        id: String(i),
        text: "Cultural committee update.",
      })),
    ],
  }).records;
  expect(records.slice(0, 3)).toMatchObject([
    { clauses: [{ key: "cgpa", value: 7 }] },
    { facts: [{ key: "cgpa", value: 7.2 }] },
    { supersedes: ["4"], facts: [{ key: "cgpa", value: 7.4 }] },
  ]);
});
