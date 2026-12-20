import { expect, it } from "vitest";
import { ticks, timeline } from "../../src/context-war/activity/model";

it("counts local calendar days with inclusive start and exclusive end", () => {
  const now = new Date(2026, 2, 9, 12);
  const at = new Date(2026, 2, 9).getTime();
  const days = timeline(
    [
      { at: at - 1, result: { decision: "eligible" } },
      { at, result: { decision: "ineligible" } },
      { at: at + 1, result: { decision: "insufficient_info" } },
      { at: new Date(2026, 2, 10).getTime(), result: { decision: "eligible" } },
    ],
    7,
    now,
  );
  expect(days).toHaveLength(7);
  expect(days.at(-2)).toMatchObject({
    reviewed: 1,
    eligible: 1,
    pending: 0,
    end: at,
  });
  expect(days.at(-1)).toMatchObject({
    at,
    reviewed: 2,
    eligible: 0,
    pending: 1,
  });
});
it("keeps five integer ticks across empty and crowded windows", () => {
  for (const max of [0, 1, 8, 57, 1020]) {
    const values = ticks(max);
    expect(values).toHaveLength(5);
    expect(values.every(Number.isInteger)).toBe(true);
    expect(values.at(-1)).toBeGreaterThanOrEqual(Math.max(1, max));
  }
});
