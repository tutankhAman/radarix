import { expect, it } from "vitest";
import { parse } from "../../src/context-war/extract/attributes";

it("keeps the graduation year distinct from the Meridian approval date", () => {
  const text =
    "Meridian Analytics final policy: minimum CGPA 7.50, no active backlogs and graduation year 2027. Approved on 4 December 2026. This version replaces the November draft.";
  expect(parse(text, true).clauses).toMatchObject([
    { key: "cgpa", value: 7.5 },
    { key: "backlogs", value: 0 },
    { key: "batch", value: 2027 },
  ]);
});
it.each([
  "Class of 2027. Published 2026-12-10.",
  "2027 graduating class only; 15/12/2026.",
  "Applicants must graduate in June 2027. Window closes December 13, 2026.",
  "Year of passing: 2027. Registration ends in 2026.",
  "The 2027 batch is eligible for the 2026 drive.",
  "YOP: 2027. Issued 2026.",
  "Pass-out year 2027; next review in 2028.",
  "2026 hiring drive for students graduating in 2027.",
  "Graduation year corrected from 2025 to 2027. Updated 2026-05-03.",
  "Graduation: 14 May 2027. Certified 19 July 2026.",
])("extracts the cohort before or after its heading for %s", (text) => {
  expect(parse(text, false).facts).toContainEqual({
    key: "batch",
    value: 2027,
  });
  expect(
    parse(text, true).clauses.filter((c) => c.key === "batch"),
  ).toMatchObject([{ key: "batch", op: "=", value: 2027 }]);
});

it.each([
  "Eligible batches: 2027 and 2028, issued 2026.",
  "Revision 2026. Open to 2027 or 2028 graduates.",
  "Class of 2027/2028. Approved 2026.",
])("extracts only the named alternatives from %s", (text) => {
  expect(
    parse(text, true).clauses.filter((c) => c.key === "batch"),
  ).toMatchObject([{ key: "batch", op: "in", value: ["2027", "2028"] }]);
});
it("keeps an undetermined graduation date missing", () => {
  expect(
    parse("Graduation year pending. Last updated on 9 Oct 2026.", false).facts,
  ).toContainEqual({ key: "batch", value: null });
  expect(
    parse("Graduation records checked on 2026-10-10.", true).clauses,
  ).toEqual([]);
});
it.each([
  "Only 2027 graduates. Approved on 4 December 2026.",
  "2027 pass-outs only, updated in 2026.",
  "Applicants must be in the graduating class of 2027. Signed 2026.",
  "Graduation must be in the year 2027. Confirmed 2026-02-01.",
])("does not invent a separate requirement for %s", (text) => {
  expect(parse(text, true).clauses).toMatchObject([
    { key: "batch", op: "=", value: 2027 },
  ]);
});
