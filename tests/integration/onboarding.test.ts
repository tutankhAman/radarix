import { expect, test } from "vitest";
import { evaluateCase } from "../../scripts/decision-run";
import { campusIds, catalog, rank } from "../../src/onboarding/catalog";
import {
  blank,
  kinds,
  modes,
  parseSaved,
  roles,
  sample,
  years,
} from "../../src/onboarding/profile";

test("every supported year has at least 72 unique open practice choices, covering all preferences", () => {
  for (const year of years) {
    const rows = rank({ ...blank, year }, []);
    expect(rows.length).toBeGreaterThanOrEqual(72);
    expect(new Set(rows.map((r) => r.job.title)).size).toEqual(rows.length);
    for (const role of roles)
      for (const kind of kinds)
        expect(
          rows.some((r) => r.job.role === role && r.job.kind === kind),
        ).toBe(true);
    for (const mode of modes)
      expect(rows.some((r) => r.job.mode === mode)).toBe(true);
  }
});
test("rare combinations return useful alternatives without claiming exact fit", () => {
  const rows = rank(
    {
      ...blank,
      year: "2032",
      skills: ["Unlisted skill"],
      roles: ["Design"],
      kinds: ["Scholarship"],
      modes: ["Hybrid"],
    },
    [],
  );
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.every((r) => r.missing.includes("Skills"))).toBe(true);
  expect(rows[0]?.job.role).toBe("Design");
});
test("personalization narrows the actual campus shortlist and never leaks fixed scores", async () => {
  const { result } = await evaluateCase("multiple-match");
  const ids = campusIds(result);
  expect(ids).toHaveLength(32);
  const ranked = rank(sample, ids);
  expect(ranked.filter((r) => r.job.source === "Campus")).toHaveLength(32);
  expect(ranked[0]?.reasons).toContain("TypeScript");
  expect(
    rank({ ...sample, year: "2028" }, ids).some((r) => r.job.id === "A-107"),
  ).toBe(false);
  expect(
    rank({ ...sample, year: "2028" }, ids).some((r) => r.job.id === "A-108"),
  ).toBe(true);
  expect(
    rank({ ...sample, year: "2032" }, ids).some(
      (r) => r.job.source === "Campus",
    ),
  ).toBe(false);
  expect(rank(sample, ids)).toEqual(ranked);
  expect(catalog.every((j) => !("fitScore" in j))).toBe(true);
});
test("broken or stale preferences are discarded", () => {
  for (const raw of [
    "",
    "{",
    "null",
    JSON.stringify({ profile: { ...sample, year: "invalid" }, ids: [] }),
  ])
    expect(parseSaved(raw)).toBeNull();
});
test("partial campus runs preserve authoritative community copies when the official source is unavailable", () => {
  const ids = campusIds({
    caseId: "multiple-match",
    status: "partial",
    shortlist: Array.from({ length: 6 }, (_, index) => ({
      sourceId: `B-${217 + index}`,
    })),
  });
  expect(ids).toHaveLength(6);
  expect(
    rank(sample, ids).filter((r) => r.job.source === "Campus"),
  ).toHaveLength(6);
});
