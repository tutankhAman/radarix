import { expect, test } from "vitest";
import { evaluateCase } from "../../scripts/decision-run";
import type { Run } from "../../src/archive/api";
import {
  changes,
  fullOverlap,
  matchesSnapshot,
  timeline,
} from "../../src/dashboard/model";
import { campusIds, rank } from "../../src/onboarding/catalog";
import { blank, sample } from "../../src/onboarding/profile";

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

test("distinguish a full outage from an interrupted feed", async () => {
  const { result } = await evaluateCase("multiple-match");
  const run = result as unknown as Run;
  expect(timeline({ ...run, status: "unavailable" }).at(-1)).toMatchObject({
    partial: false,
    unavailable: true,
  });
});
test("full preference overlap requires city, field and every requested skill", () => {
  const pune = { ...blank, city: "Pune" };
  const jobs = rank(pune, []);
  expect(
    jobs
      .filter((m) => fullOverlap(m, pune))
      .every((m) => m.job.city === "Pune"),
  ).toBe(true);
  expect(jobs.some((m) => !fullOverlap(m, pune))).toBe(true);
  const top = rank(sample, [])[0];
  if (!top) throw Error("Missing practice catalog");
  expect(fullOverlap(top, sample)).toBe(false);
  const exact = { ...sample, skills: ["SQL"] };
  expect(fullOverlap(top, exact)).toBe(true);
  expect(fullOverlap({ ...top, reasons: [] }, exact)).toBe(false);
});
