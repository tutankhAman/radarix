import { expect, test } from "vitest";
import { extract } from "../../src/context-war/extract";

function read(question: string, ...texts: string[]) {
  return extract({
    case_id: "scope",
    question,
    documents: texts.map((text, i) => ({ id: `R${i + 1}`, text })),
  }).records;
}
const question = "Does Asha qualify for the Nexa drive?";
test.each([
  question,
  "Is Asha eligible for Nexa's recruitment drive?",
  "Can Asha sit for the placement drive of Nexa?",
  "Student: Asha. Drive: Nexa. Eligible?",
  "Can Asha participate in the Nexa drive?",
  "Does Asha satisfy Nexa's requirements?",
  "Asha — eligible for Nexa?",
  "For Nexa, is Asha eligible?",
  "Does Asha meet the Nexa placement criteria?",
])("excludes similarly named students and companies for %s", (q) => {
  expect(
    read(
      q,
      "Nexa placement policy (final): CGPA 7.0 or above.",
      "Final policy for Nexar: minimum CGPA 8.0.",
      "Official transcript: Asha CGPA 7.2.",
      "Official transcript: Ashanti CGPA 6.0.",
    ).map((r) => r.kind),
  ).toEqual(["final", "other", "official", "other"]);
});
test("links omitted names via scoped correction references only", () => {
  expect(
    read(
      question,
      "Official transcript, Asha: CGPA 7.5.",
      "Official transcript, Isha: CGPA 8.1.",
      "Official correction to R1: CGPA corrected to 6.8.",
      "Official correction to R2: CGPA corrected to 8.7.",
      "Official transcript, Isha: CGPA corrected to 8.8 (replaces R4).",
      "Nexa final policy: min CGPA 7.0.",
      "Official notice amending R6: minimum CGPA is now 7.4.",
    ).map((r) => r.kind),
  ).toEqual([
    "official",
    "other",
    "correction",
    "other",
    "other",
    "final",
    "amendment",
  ]);
});
test("understands final superseding draft, unnamed policy amendments, and campus authority", () => {
  expect(
    read(
      question,
      "Nexa drive final policy supersedes the draft: CGPA 7.0 or above.",
      "Official notice amends the final policy: CGPA 7.5.",
      "Nexa policy proposal (draft): CGPA 6.",
      "Nexa drive briefing: auditorium doors open at 9.",
      "Official correction, Asha for Nexa drive: CGPA 7.6.",
      "Exam Office notice, Asha: no active backlogs.",
      "Candidate group message: Nexa policy changed to CGPA 8.",
      "Asha claims her official transcript says CGPA 9.5.",
      "Nexa drive policy (last year's): CGPA 9.",
      "Official placement notice for Nexa: minimum CGPA now 7.6.",
    ).map((r) => r.kind),
  ).toEqual([
    "final",
    "amendment",
    "draft",
    "other",
    "correction",
    "official",
    "other",
    "other",
    "other",
    "amendment",
  ]);
});
test("handles unnamed records without assigning other named students or drives", () => {
  expect(
    read(
      question,
      "Final placement policy: CGPA of 7.0, zero active backlogs.",
      "Transcript: CGPA 7.2.",
      "Exam cell record: no active backlogs.",
      "Final policy for Tera: CGPA 8.5.",
      "Transcript: Rohit CGPA 6.4.",
      "Exam cell record: Vikram has 2 active backlogs.",
    ).map((r) => r.kind),
  ).toEqual(["final", "official", "official", "other", "other", "other"]);
});
test("generic attendance and backlog headings cannot hide another student's name", () => {
  expect(
    read(
      question,
      "Official attendance register for Ashani: 78%.",
      "Exam office: no active backlogs on the record of Tara Kapoor.",
      "Official attendance: 78%.",
    ).map((r) => r.kind),
  ).toEqual(["other", "other", "official"]);
});
test("graduation phrasing produces one threshold", () => {
  expect(
    read(
      question,
      "Final Nexa policy: applicants must graduate in 2028 and have no active backlogs.",
    )[0]?.clauses.map((c) => c.key),
  ).toEqual(["backlogs", "batch"]);
});
