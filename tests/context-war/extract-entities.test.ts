import { expect, test } from "vitest";
import { extract } from "../../src/context-war/extract";

function identify(question: string, student: string, company: string) {
  const texts = [
    `Final policy for ${company}: CGPA >=7.`,
    `Spring recruitment policy (final) for ${company.split(" ")[0]} Forge: CGPA >=8.`,
    `Official transcript for ${student}: CGPA 7.2.`,
    `Official transcript for ${student.split(" ")[0]} Patel: CGPA 6.8.`,
  ];
  return extract({
    case_id: "entity",
    question,
    documents: texts.map((text, i) => ({ id: `ID${i + 1}`, text })),
  }).records.map((r) => r.kind);
}
const target = ["final", "other", "official", "other"];

test.each([
  "campus",
  "hiring",
  "recruiting",
  "campus hiring",
  "off-campus recruitment",
  "placement",
  "internship",
  "summer placement",
  "spring 2027",
  "engineering graduate recruitment",
  "graduate trainee hiring",
  "annual campus selection",
  "full-time recruitment",
])("recognizes the company before a %s drive", (phrase) => {
  expect(
    identify(
      `Is Noor Das eligible for the Indigo Labs ${phrase} drive?`,
      "Noor Das",
      "Indigo Labs",
    ),
  ).toEqual(target);
});
test.each([
  "Can Noor Das apply for Indigo Labs' hiring round?",
  "Does Noor Das satisfy Indigo Labs’ eligibility requirements?",
  "Does Noor Das meet the criteria for the Indigo Labs recruitment drive?",
  "Is Noor Das eligible to participate in Indigo Labs' placement drive?",
  "For the Indigo Labs drive, does Noor Das qualify?",
  "Student: Noor Das. Company: Indigo Labs.",
  "Is Noor Das eligible for the placement drive by Indigo Labs?",
  "Can Noor Das participate in the drive conducted by Indigo Labs?",
  "Should the placement office shortlist Noor Das for Indigo Labs?",
  "Given the records, determine whether Noor Das qualifies for Indigo Labs.",
  "Noor Das — eligible for Indigo Labs?",
  "Can Noor Das register for the Indigo Labs drive?",
  "Does Noor Das qualify for the Indigo Labs drive according to the latest rules?",
])("resolves full names in %s", (q) => {
  expect(identify(q, "Noor Das", "Indigo Labs")).toEqual(target);
});
test("preserves punctuation in original documents while matching apostrophes, dash variants and accents", () => {
  expect(
    identify(
      "Does José D’Souza qualify for the Zen–Labs drive?",
      "José D'Souza",
      "Zen-Labs",
    ),
  ).toEqual(target);
});
test("does not extend single names to another person's surname or a different employer", () => {
  expect(
    identify("Does Noor qualify for the Indigo drive?", "Noor", "Indigo"),
  ).toEqual(target);
});
