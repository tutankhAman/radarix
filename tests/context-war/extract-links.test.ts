import { expect, test } from "vitest";
import { extract } from "../../src/context-war/extract";

function read(...records: [string, string][]) {
  return extract({
    case_id: "links",
    question: "Does Mira qualify for Orion?",
    documents: records.map(([id, text]) => ({ id, text })),
  }).records;
}
test("follows correction chains, even out of order and with shorthand values", () => {
  expect(
    read(
      ["rev2", "Official correction to rev1: corrected value is 7.8."],
      ["rev1", "Official correction to D7: value should read 6.7."],
      ["D7", "Official Mira transcript: CGPA 7.1."],
    ),
  ).toMatchObject([
    {
      kind: "correction",
      supersedes: ["rev1"],
      facts: [{ key: "cgpa", value: 7.8 }],
    },
    {
      kind: "correction",
      supersedes: ["D7"],
      facts: [{ key: "cgpa", value: 6.7 }],
    },
    { kind: "official", facts: [{ key: "cgpa", value: 7.1 }] },
  ]);
});

test("references punctuation-bearing IDs and infers only a unique numeric attribute", () => {
  expect(
    read(
      ["TX:A.01", "Official transcript: Mira, CGPA 7.2."],
      ["A-new", "Official correction to [TX:A.01]: new value is 7.7."],
      ["R", "Registrar, Mira: CGPA 6.9 and 1 active backlog."],
      ["fix", "Official correction to R: value is 7.4."],
    ),
  ).toMatchObject([
    {},
    {
      kind: "correction",
      supersedes: ["TX:A.01"],
      facts: [{ key: "cgpa", value: 7.7 }],
    },
    {},
    { facts: [] },
  ]);
});

test("a correction link cannot silently change the named student", () => {
  expect(
    read(
      ["R1", "Official transcript: Mira, CGPA 7.2."],
      ["R2", "Official correction to R1 for Tariq: CGPA 6.2."],
      ["R3", "Official correction to R1: Tariq’s CGPA is 6.2."],
      ["R4", "Official correction to R1: CGPA 7.5."],
    ),
  ).toMatchObject([
    {},
    { kind: "other" },
    { kind: "other" },
    { kind: "correction" },
  ]);
});

test("does not invent facts when a reference cycle lacks a grounded student", () => {
  expect(
    read(
      ["D1", "Official correction to D2: value 7.3."],
      ["D2", "Official correction to D1: value 7.6."],
    ),
  ).toMatchObject([{ facts: [] }, { facts: [] }]);
});
