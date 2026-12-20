import { expect, test } from "vitest";
import { main } from "../../workflows/discovery";

const now = 1800000000000;
const base = {
  identity: 0,
  region: "yes",
  cohort: "yes",
  deadline: now + 86400000,
  expiry: null,
  published: now - 3000,
  skills: 2,
};
function run(
  ...rows: Partial<Record<keyof typeof base, string | number | null>>[]
) {
  return main({
    facts: JSON.stringify({
      now,
      health: [true, true],
      rows: rows.map((r, i) => ({ ...base, identity: i, ...r })),
    }),
  }).result;
}
test("honor exact instants, missing evidence and conservative deduplication", () => {
  const result = run(
    { deadline: null, expiry: now + 1, cohort: "unknown", region: "unknown" },
    { deadline: now },
    { expiry: now },
    { region: "no" },
    { cohort: "no" },
    {},
    { identity: 5 },
  );
  result.decisions.sort((a, b) => a.index - b.index);
  expect(result.decisions.map((row) => row.action)).toEqual([
    "review",
    "expired",
    "expired",
    "excluded",
    "excluded",
    "confirmed",
    "duplicate",
  ]);
  expect(result.decisions[0]?.reasons).toHaveLength(3);
  expect(result.decisions.filter((row) => row.score !== null)).toHaveLength(1);
  expect(result.decisions[6]?.duplicateOf).toBe(5);
});
test("conflicting duplicate evidence never promotes a lead", () => {
  expect(run({}, { identity: 0, cohort: "no" }).decisions[0]?.action).toBe(
    "review",
  );
});
test("rank confirmed by skill evidence with stable ties and review by recency", () => {
  expect(
    run(
      { skills: 1 },
      { skills: 3 },
      { skills: 3 },
      { deadline: null },
      { published: now, deadline: null },
    ).decisions.map((row) => row.index),
  ).toEqual([1, 2, 0, 4, 3]);
});
