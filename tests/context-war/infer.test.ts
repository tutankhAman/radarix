import { expect, it } from "vitest";
import { examples } from "../../src/context-war/examples";
import { infer } from "../../src/context-war/import/infer";

const read = (...texts: string[]) =>
  infer(texts.map((text, i) => ({ id: `D${i + 1}`, text })));
it("extracts names from the bundled PDF and DOCX text", () => {
  expect(
    read(
      "Nexa drive policy (final): CGPA of at least 7.0.",
      "Official transcript, Asha: CGPA 7.2.",
    ),
  ).toEqual({ students: ["Asha"], drives: ["Nexa"] });
});
it("preserves alternatives when credible sources disagree", () => {
  expect(infer(examples[0]?.documents ?? [])).toEqual({
    students: ["Asha"],
    drives: ["Nexa"],
  });
  expect(infer(examples[1]?.documents ?? [])).toEqual({
    students: [
      "Mira",
      "Mita",
      "Sanjay",
      "Ravi",
      "Lila",
      "Tara",
      "Zoya",
      "Neel",
      "Ishan",
    ],
    drives: ["Orbit", "Vela"],
  });
  expect(infer(examples[2]?.documents ?? [])).toEqual({
    students: ["Dev"],
    drives: ["Lumen"],
  });
});
it("reads multiword names, corrections and varied headings without casing changes", () => {
  expect(
    read(
      "Final policy for the Indigo Labs hiring drive: min CGPA 7.0.",
      "Official placement policy for Indigo Labs: active backlog count must be 0.",
      "Official transcript for Mira Das: 7.5 CGPA.",
      "Official correction to D3, Mira Das: CGPA 7.1.",
      "Exam cell record: Mira Das has no active backlogs.",
      "Registrar, MIRA DAS: academic status confirmed.",
    ),
  ).toEqual({ students: ["Mira Das"], drives: ["Indigo Labs"] });
});
it("distinguishes labelled names and possessive subjects from arbitrary prose", () => {
  expect(
    read(
      "Final eligibility rules for Nova Group: 2027 only.",
      "Registrar record — José D’Souza: no active backlogs.",
      "Exam cell record for Aria-Lou Khan: 1 active backlog.",
      "Official transcript: Tara Singh’s CGPA is 7.1.",
      "Official student record\nStudent name: Jane Doe\nCGPA: 7.4",
      "Official correction to D3: Aria-Lou Khan's CGPA corrected to 7.7.",
    ),
  ).toEqual({
    students: ["José D’Souza", "Aria-Lou Khan", "Tara Singh", "Jane Doe"],
    drives: ["Nova Group"],
  });
});
it("skips messages, old policy, and draft companies when a final exists", () => {
  expect(
    read(
      "Orbit policy (draft): CGPA 8.5.",
      "Archived Moon drive policy (final): CGPA 8.",
      "Nexa drive policy (final): CGPA 7.0.",
      "Group chat: Official transcript, Rhea: CGPA 9.0.",
      "Message from a senior: Nova final policy: all eligible.",
      "Class rep says: Official transcript, Zara: CGPA 9.",
      "Message from Harsh: Mira has no backlogs.",
      "Official transcript: CGPA 7.0.",
      "Exam cell notice: Result pending.",
      "Official correction to D2: corrected value is 8.",
    ),
  ).toEqual({ students: [], drives: ["Nexa"] });
});
it("retains a draft name as a suggestion when it is the only available policy", () => {
  expect(
    read(
      "Draft policy for Arc Systems: CGPA 7.2.",
      "Official transcript, Sara: CGPA 8.1.",
    ),
  ).toEqual({ students: ["Sara"], drives: ["Arc Systems"] });
});
it("leaves both pickers blank if the records are unnamed", () => {
  expect(
    read(
      "Final placement drive policy: CGPA 7.0.",
      "Official transcript: CGPA 7.2.",
      "Exam cell record: No active backlogs.",
      "Library notice: Jane should return her books.",
      "Student name: Jamie",
    ),
  ).toEqual({ students: [], drives: [] });
});

it("handles possessive headings and parenthetical student labels", () => {
  expect(
    read(
      "Transcript of Neel Sharma: CGPA 7.8.",
      "Official transcript (Asha): CGPA 7.7.",
      "Exam cell record for José D'Souza: No active backlogs.",
      "Priya Das's official transcript: CGPA 7.5.",
      "Nexa Labs’ final policy: minimum CGPA of 7.",
    ),
  ).toEqual({
    students: ["Neel Sharma", "Asha", "José D'Souza", "Priya Das"],
    drives: ["Nexa Labs"],
  });
});
it("does not promote administrative terms to names", () => {
  expect(
    read(
      "Official transcript: Grade Point Average 7.3.",
      "Registrar: This record is pending.",
      "Official correction to R1: New CGPA 7.2.",
      "Exam cell: Backlog status unknown.",
      "Final policy: Eligible candidates must have a 7 CGPA.",
      "Campus placement drive policy (final): Minimum CGPA 7.0.",
    ),
  ).toEqual({ students: [], drives: [] });
});
