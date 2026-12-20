import { expect, test } from "vitest";
import { evaluateCase } from "../../scripts/decision-run";
import type { Run } from "../../src/archive/api";
import { changes, matchesSnapshot, timeline } from "../../src/dashboard/model";
import { campusIds } from "../../src/onboarding/catalog";
import { sample } from "../../src/onboarding/profile";

test("chart labels simulation and anchors its final point to the real campus decision", async () => {
  const { result } = await evaluateCase("multiple-match");
  const run = result as unknown as Run;
  const history = timeline(run);
  expect(history).toHaveLength(30);
  expect(history.at(-1)).toMatchObject({
    simulated: false,
    raw: 48,
    unique: 42,
    matched: 32,
  });
  expect(
    history
      .slice(0, -1)
      .every(
        (d) =>
          d.simulated &&
          d.raw >= d.unique &&
          d.unique >= d.matched &&
          d.matched >= 0,
      ),
  ).toBe(true);
  expect(timeline().every((d) => d.simulated)).toBe(true);
  expect(history).toEqual(timeline(run));
  expect(changes(run, run)).toEqual({ added: [], removed: [] });
  const data = {
    profile: sample,
    sample: true,
    ids: campusIds(run),
    status: "complete",
  } as const;
  expect(matchesSnapshot(data, run)).toBe(true);
  expect(matchesSnapshot({ ...data, ids: [] }, run)).toBe(false);
  expect(matchesSnapshot({ ...data, status: "unavailable" }, run)).toBe(false);
});
