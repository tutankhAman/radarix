import { expect, test } from "vitest";
import { extract } from "../../src/context-war/extract";
import { prove } from "../../src/context-war/proof";
import type { Decision, Packet } from "../../src/context-war/types";

const question = "Is Asha eligible for the Nexa placement drive?";
const base = {
  p: "Nexa final drive policy: minimum CGPA 7.0 and no active backlogs.",
  t: "Official transcript, Asha: CGPA 7.1.",
  e: "Exam cell record for Asha: zero active backlogs.",
};
type Pair = [string, Record<string, string>, Decision, string[], string?];
const cases: Pair[] = [
  [
    "wrong person with same first name",
    {
      ...base,
      t: "Official transcript, Asha Devi: CGPA 7.1.",
      e: "Exam cell record for Asha Devi: no active backlogs.",
      b: "Official transcript, Asha Roy: CGPA 6.0.",
    },
    "eligible",
    ["p", "t", "e"],
    "Does Asha Devi qualify for the Nexa drive?",
  ],
  [
    "a different company shares a prefix",
    {
      ...base,
      p: "Nexa Digital final policy: CGPA 7 or above, no active backlogs.",
      a: "Nexa Motors final policy: CGPA 9 or above.",
    },
    "eligible",
    ["p", "t", "e"],
    "Does Asha qualify for Nexa Digital?",
  ],
  [
    "unverified chat quoting a policy",
    { ...base, a: "Group chat: Official transcript, Asha: CGPA 6." },
    "eligible",
    ["p", "t", "e"],
  ],
  [
    "a quoted authority inside a personal message",
    {
      ...base,
      a: "Message from a student: the official transcript says Asha has CGPA 6.",
    },
    "eligible",
    ["p", "t", "e"],
  ],
  [
    "policy explicitly supersedes a draft",
    {
      ...base,
      p: "Nexa drive policy (final) now requires CGPA 7.0 and zero active backlogs.",
      d: "Nexa draft policy: CGPA 8.",
    },
    "eligible",
    ["p", "t", "e"],
  ],
  [
    "waiver applies to failing clause",
    {
      ...base,
      e: "Exam cell record for Asha: one active backlog.",
      w: "Official amendment to Nexa policy: the backlog requirement is waived.",
    },
    "eligible",
    ["p", "w", "t"],
  ],
  [
    "waiver is irrelevant to independent disqualification",
    {
      ...base,
      t: "Official transcript, Asha: CGPA 6.9.",
      w: "Official amendment to Nexa policy: the backlog requirement is waived.",
    },
    "ineligible",
    ["p", "t"],
  ],
  [
    "correction inherits grade subject",
    { ...base, c: "Official correction to record t: corrected value 6.8." },
    "ineligible",
    ["p", "c"],
  ],
  [
    "ignore old notice",
    { ...base, a: "Nexa policy (final, previous year): CGPA 8." },
    "eligible",
    ["p", "t", "e"],
  ],
  [
    "roll number should not mask the grade",
    { ...base, t: "Official transcript of Asha (ID 1234): CGPA 6.95." },
    "ineligible",
    ["p", "t"],
  ],
  [
    "superseded transcript with a high value",
    {
      ...base,
      c: "Registrar correction for Asha: CGPA should read 6.8 instead of 7.1.",
    },
    "ineligible",
    ["p", "c"],
  ],
  [
    "same factual result phrased as a cap",
    {
      ...base,
      p: "Nexa drive final policy: minimum GPA 7.0. No more than 1 active backlog.",
      e: "Exam cell record: Asha has one active backlog.",
    },
    "eligible",
    ["p", "t", "e"],
  ],
  [
    "single record combines grade and backlog",
    {
      p: base.p,
      t: "Official academic record, Asha: CGPA 7.4, active backlogs: 0.",
    },
    "eligible",
    ["p", "t"],
  ],
  [
    "incomplete result",
    { p: base.p, e: base.e, t: "Exam cell notice for Asha: result pending." },
    "insufficient_info",
    ["p", "t"],
  ],
  [
    "different branch",
    {
      p: "Nexa final placement policy: CSE or IT students only, minimum CGPA 7.",
      t: base.t,
      b: "Official student record, Asha: branch is ECE.",
    },
    "ineligible",
    ["p", "b"],
  ],
  [
    "definite failure even with a grade conflict",
    {
      ...base,
      t2: "Official transcript for Asha: CGPA 6.6.",
      e: "Exam cell record for Asha: two active backlogs.",
    },
    "ineligible",
    ["p", "e"],
  ],
];
test.each(cases)("%s", (_, docs, decision, ids, q) => {
  const packet: Packet = {
    case_id: "varied",
    question: q ?? question,
    documents: Object.entries(docs).map(([id, text]) => ({ id, text })),
  };
  for (const documents of [packet.documents, [...packet.documents].reverse()]) {
    const result = prove(extract({ ...packet, documents }));
    expect([result.decision, result.evidence.sort()]).toEqual([
      decision,
      [...ids].sort(),
    ]);
  }
});
