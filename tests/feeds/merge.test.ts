import { expect, test } from "vitest";
import { A, B } from "../../fixtures/morning-five";
import { main } from "../../workflows/nodes/merge";
import { main as normalize } from "../../workflows/nodes/normalize";

const batches = [
  { feed: "A" as const, rows: A.jobs },
  { feed: "B" as const, rows: B.listings },
];
const fixture = normalize({ batches });
test("one stable organizer link and four records regardless of arrival order", () => {
  const result = main(fixture);
  expect(result).toEqual(main(normalize({ batches: [...batches].reverse() })));
  expect(result.records).toHaveLength(4);
  expect(result.records[0]).toMatchObject({
    canonicalId: "A:A-101",
    memberIds: ["A:A-101", "B:B-201"],
    reason: "roleId",
    chosen: { sourceUrl: A.jobs[0]?.url },
    conflicts: [],
  });
  expect(result.merged).toHaveLength(1);
  expect(
    main({ ...fixture, priorities: { "B:B-201": 0, "A:A-101": 1 } }).merged[0]
      ?.canonicalId,
  ).toBe("B:B-201");
});
function pair(
  changes: Record<string, unknown>,
  first: Record<string, unknown> = {},
) {
  const row = {
    ...A.jobs[0],
    role: null,
    organization: "Café",
    location: "Paris",
    ...first,
  };
  return main(
    normalize({
      batches: [
        {
          feed: "A",
          rows: [
            row,
            {
              ...row,
              id: "other",
              organization: "CAFE\u0301",
              url: "https://mirror.example/job",
              ...changes,
            },
          ],
        },
      ],
    }),
  );
}
test("fallback requires a distinguishing field and respects scoped identities", () => {
  expect(pair({}).records[0]?.reason).toBe("fields");
  for (const change of [
    { location: "Rome" },
    { organization: "Other" },
    { cohort: "2028" },
    { role: "B" },
  ]) {
    expect(pair(change, { role: "A", cohort: "2027" }).records).toHaveLength(2);
  }
  expect(pair({ kind: "Event" }).records).toHaveLength(2);
  expect(
    pair({ kind: "Event" }, { role: "A" }).records[0]?.conflicts,
  ).toContain("type");
  expect(pair({}, { location: null }).records).toHaveLength(2);
  expect(
    pair({ url: "https://northstar.example/jobs/NS-17" }, { location: null })
      .records[0]?.reason,
  ).toBe("url");
});
test("conflicting eligibility holds both claims and duplicate IDs never disappear", () => {
  const result = pair({ years: "2028" }).records[0];
  expect(result?.conflicts).toContain("eligibility");
  expect(result?.members).toHaveLength(2);
  expect(pair({ id: "A-101" }).records).toHaveLength(2);
});

test("each mirror keeps its own match basis", () => {
  const rows = [
    A.jobs[0],
    { ...A.jobs[0], id: "second", url: "https://other.example" },
    { ...A.jobs[0], id: "third", role: null },
  ];
  expect(
    main(normalize({ batches: [{ feed: "A", rows }] })).merged.map(
      (m) => m.reason,
    ),
  ).toEqual(["roleId", "url"]);
});
test("an impossible deadline cannot agree with a normalized date", () => {
  expect(
    pair({ closes: "2026-02-30T10:00:00Z" }, { closes: "2026-03-02T10:00:00Z" })
      .records[0]?.conflicts,
  ).toContain("deadline");
  expect(
    pair({}, { closes: "2026-02-30T10:00:00Z" }).records[0]?.reviewRequired,
  ).toBe(true);
});
test("IDs for malformed rows stay local to the source", () => {
  const inputs = [
    { feed: "A" as const, rows: [null] },
    { feed: "B" as const, rows: [{}] },
  ];
  expect(main(normalize({ batches: inputs }))).toEqual(
    main(normalize({ batches: [...inputs].reverse() })),
  );
});

test("conflicting authoritative IDs sharing one canonical URL stay distinct and held", () => {
  const result = pair(
    { role: "B", url: "https://northstar.example/jobs/NS-17" },
    { role: "A" },
  );
  expect(result.records).toHaveLength(2);
  for (const record of result.records)
    expect(record.conflicts).toContain("identity");
});

test("a weak mirror cannot attach arbitrarily when two roles share all fallback fields", () => {
  const rows = ["NS-17", null, "NS-18"].map((role, i) => ({
    ...A.jobs[0],
    role,
    id: String(i),
    location: "Mumbai",
    url: `https://example.org/jobs/${i}`,
  }));
  const result = main(normalize({ batches: [{ feed: "A", rows }] }));
  expect(result.distinctCount).toBe(3);
  expect(
    result.records.find((r) => r.chosen.sourceId === "1")?.conflicts,
  ).toContain("identity");
});
test("a claimed URL outranks weaker fields in every priority order", () => {
  const first = { ...A.jobs[0], id: "1", location: "Paris" };
  const mirror = {
    ...first,
    id: "2",
    role: null,
    url: "https://example.org/third",
  };
  const third = {
    ...mirror,
    id: "3",
    role: "NS-18",
    title: "Design Internship",
  };
  const input = normalize({
    batches: [{ feed: "A", rows: [first, mirror, third] }],
  });
  for (const preferred of ["A:1", "A:2", "A:3"]) {
    const result = main({ ...input, priorities: { [preferred]: 0 } });
    const group = result.records.find((r) => r.memberIds.includes("A:2"));
    expect(group?.memberIds.slice().sort()).toEqual(["A:2", "A:3"]);
    expect(group?.reason).toBe("url");
    expect(group?.conflicts).toContain("title");
  }
});

test("overlapping URL disputes hold all involved roles regardless of priority", () => {
  const rows = [
    ["x", "a"],
    ["x", "b"],
    ["y", "a"],
    ["z", "b"],
  ].map(([role, url], id) => ({
    ...A.jobs[0],
    id: String(id),
    role,
    url: `https://example.org/${url}`,
  }));
  const input = normalize({ batches: [{ feed: "A", rows }] });
  for (const key of ["A:0", "A:1", "A:2", "A:3"]) {
    const { records } = main({ ...input, priorities: { [key]: 0 } });
    expect(records).toHaveLength(3);
    for (const record of records)
      expect(record.conflicts).toContain("identity");
  }
});
