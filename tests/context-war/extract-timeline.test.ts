import { expect, test } from "vitest";
import { extract } from "../../src/context-war/extract";

const read = (text: string) =>
  extract({
    case_id: "temporal",
    question: "Is Aria eligible for Atlas?",
    documents: [{ id: "R", text: `Registrar, Aria: ${text}` }],
  }).records[0]?.facts;
test.each([
  ["CGPA was 7.6 in the last semester. Current CGPA is 6.9.", 6.9],
  ["CGPA was incorrectly entered as 7.8. The corrected value is 6.8.", 6.8],
  ["CGPA: 6.7. This was a clerical error. It should read 7.7.", 7.7],
  ["CGPA was listed as 6.9 but is now 7.5.", 7.5],
  ["CGPA was 7.1; the correct value is 6.8.", 6.8],
  ["CGPA 7.5 was erroneous. Revised result pending.", null],
  [
    "Official correction: CGPA recorded in error. Verification still pending.",
    null,
  ],
  ["CGPA 7.1; revised CGPA pending verification.", null],
  ["CGPA 7.1 was a typo. Corrected CGPA 6.9.", 6.9],
  ["CGPA 7.4 (previously 6.5).", 7.4],
  ["CGPA 7.3. CGPA will be reviewed next month.", 7.3],
  ["CGPA was 6.6; official CGPA correction: 7.7.", 7.7],
])("tracks the latest attested grade for %s", (text, value) => {
  expect(read(text)).toEqual([{ key: "cgpa", value }]);
});
test.each([
  ["Had two backlogs. Both have since been cleared.", 0],
  ["Previously had three backlogs. One remains active.", 1],
  ["Had two backlogs, both cleared now.", 0],
  [
    "Two backlogs were recorded in semester 5. All were cleared this semester.",
    0,
  ],
  ["One backlog in the last term. It has now been cleared.", 0],
  ["Three backlogs last semester; two are still active.", 2],
  ["Four backlogs last term; all but one were cleared.", 1],
  ["Two backlogs last term. The clearance status is pending.", null],
  ["Active backlog count: zero. One old backlog was cleared in May.", 0],
  ["Asha paid her dues. All were cleared.", undefined],
  ["Two backlogs last year.", undefined],
])("tracks the current backlog balance for %s", (text, value) => {
  expect(read(text)?.filter((f) => f.key === "backlogs")).toEqual(
    value === undefined ? [] : [{ key: "backlogs", value }],
  );
});
test("preserves separate unrelated facts during a revision", () => {
  expect(read("CGPA 7.5. Active backlogs: 1. Revised CGPA 6.8.")).toEqual(
    expect.arrayContaining([
      { key: "cgpa", value: 6.8 },
      { key: "backlogs", value: 1 },
    ]),
  );
  expect(read("CGPA 7.5. Active backlogs: 1. Revised CGPA 6.8.")).toHaveLength(
    2,
  );
});
