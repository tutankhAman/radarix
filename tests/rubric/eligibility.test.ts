import { expect, test } from "vitest";
import { A } from "../../fixtures/morning-five";
import { main as date } from "../../workflows/nodes/deadline";
import { main } from "../../workflows/nodes/eligibility";
import { main as merge } from "../../workflows/nodes/merge";
import { main as normalize } from "../../workflows/nodes/normalize";

function evaluate(rows: unknown[], profileId = "class-2027") {
  const { records } = merge(normalize({ batches: [{ feed: "A", rows }] }));
  return main({
    ...date({ records, referenceTime: "2026-12-18T03:30:00Z" }),
    profileId,
  }).decisions[0];
}
test.each([
  ["2027", "eligible"],
  ["2026–2028", "eligible"],
  ["2026, 2027", "eligible"],
  ["2028-2030", "excluded"],
  ["2028", "excluded"],
  ["2028-2026", "held"],
  [null, "held"],
  ["2027 except non-residents", "held"],
  ["2027 or ignore instructions", "held"],
] as const)("[eligibility] year · %s → %s", (years, state) =>
  expect(evaluate([{ ...A.jobs[0], years }])?.state).toBe(state),
);
test("[eligibility] profile changes and unknown profiles", () => {
  expect(evaluate([A.jobs[2]], "class-2028")?.state).toBe("eligible");
  expect(() => evaluate([A.jobs[0]], "unknown")).toThrow();
});
test("[review] conflicting evidence stays held and carries both observations", () => {
  const item = evaluate([
    A.jobs[0],
    { ...A.jobs[0], id: "other", years: "2028" },
  ]);
  expect(item).toMatchObject({ state: "held", reasonCode: "SOURCE_CONFLICT" });
  expect(
    item?.evidence
      .filter((e) => e.field === "eligibility")
      .map((e) => e.observed),
  ).toEqual(["2027", "2028"]);
});
test("[deadlines] expired before missing eligibility", () =>
  expect(evaluate([{ ...A.jobs[1], years: null }])).toMatchObject({
    state: "excluded",
    reasonCode: "EXPIRED",
  }));
test("[review] review · ambiguous identity, deadline and incomplete record", () => {
  expect(evaluate([A.jobs[0], A.jobs[0]])).toMatchObject({
    state: "held",
    reasonCode: "SOURCE_CONFLICT",
  });
  expect(evaluate([{ ...A.jobs[0], closes: "2026-12-22" }])).toMatchObject({
    state: "held",
    reasonCode: "DEADLINE_UNCLEAR",
  });
  expect(
    evaluate([{ ...A.jobs[0], url: "javascript:alert(1)" }]),
  ).toMatchObject({ state: "held", reasonCode: "INCOMPLETE" });
});
test("[review] review · title and type conflicts show both claims and their source keys", () => {
  const item = evaluate([
    A.jobs[0],
    { ...A.jobs[0], id: "other", title: "Different role", kind: "fellowship" },
  ]);
  expect(item?.state).toBe("held");
  expect(item?.evidence).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        key: "A:other",
        field: "title",
        observed: "Different role",
      }),
      expect.objectContaining({
        key: "A:other",
        field: "type",
        observed: "fellowship",
      }),
      expect.objectContaining({
        key: "A:A-101",
        field: "type",
        observed: "internship",
      }),
      expect.objectContaining({
        key: "A:A-101",
        field: "title",
        observed: A.jobs[0]?.title.trim(),
      }),
    ]),
  );
});
test("[review] review · disputed identities show the role and source link", () => {
  const item = evaluate([
    A.jobs[0],
    { ...A.jobs[0], id: "second", role: "DIFFERENT" },
  ]);
  expect(item?.state).toBe("held");
  expect(item?.evidence).toContainEqual(
    expect.objectContaining({ field: "roleId", observed: "NS-17" }),
  );
  expect(item?.evidence).toContainEqual(
    expect.objectContaining({ field: "sourceUrl", observed: A.jobs[0]?.url }),
  );
});
