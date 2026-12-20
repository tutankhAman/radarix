import { expect, test } from "vitest";
import { main } from "../../workflows/discovery";

const now = Date.parse("2026-12-20T11:00:00Z");
const base = {
  identity: 0,
  region: "yes",
  cohort: "yes",
  deadline: now + 1000,
  expiry: null,
  published: now - 1,
  skills: 2,
  closing: "instant",
  checks: 0,
  conflict: false,
  state: "read",
  day: null,
};
function check(overrides: Record<string, unknown> = {}) {
  const data = {
    v: 2,
    now,
    health: [true, true],
    rows: [{ ...base, ...overrides }],
  };
  return main({ facts: JSON.stringify(data) }).result.decisions[0];
}
test("confirmed needs an exact future cutoff and no unverified conditions", () => {
  expect(check()?.action).toBe("confirmed");
  for (const change of [
    { checks: 1 },
    { checks: 32 },
    { state: "truncated" },
    { state: "missing" },
    { conflict: true },
    { cohort: "unknown" },
    { region: "unknown" },
  ]) {
    expect(check(change)?.action).toBe("review");
  }
});
test.each(["rolling", "unknown"])(
  "matching cohort with %s cutoff stays unranked",
  (closing) => {
    expect(check({ deadline: null, closing })).toMatchObject({
      action: "likely",
      score: null,
    });
    expect(check({ deadline: null, closing, checks: 1 })?.action).toBe(
      "review",
    );
    expect(check({ deadline: null, closing, cohort: "unknown" })?.action).toBe(
      "review",
    );
  },
);
test("date-only cutoff has no invented time, but expires after every timezone has passed it", () => {
  const date = { deadline: null, closing: "date" };
  expect(check({ ...date, day: Date.parse("2016-10-01") })?.action).toBe(
    "expired",
  );
  expect(check({ ...date, day: Date.parse("2026-12-19") })?.action).toBe(
    "review",
  );
  expect(check({ ...date, day: Date.parse("2027-02-20") })?.action).toBe(
    "review",
  );
});
test("conflicting or incomplete evidence cannot exclude a cohort", () => {
  expect(check({ cohort: "no", conflict: true })?.action).toBe("review");
  expect(check({ cohort: "no", state: "truncated" })?.action).toBe("review");
  expect(check({ cohort: "no" })?.action).toBe("excluded");
});
test("the graph applies the same derived cohort mask to both profiles", () => {
  const run = (profileBit: number) =>
    main({
      facts: JSON.stringify({
        v: 2,
        profileBit,
        now,
        health: [true],
        rows: [{ ...base, cohort: 1 }],
      }),
    }).result.decisions[0]?.action;
  expect(run(1)).toBe("confirmed");
  expect(run(2)).toBe("excluded");
});
