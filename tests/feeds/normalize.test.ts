import { expect, test } from "vitest";
import { A, B } from "../../fixtures/morning-five";
import { main } from "../../workflows/nodes/normalize";

test("raw evidence survives normalization of both shapes", () => {
  const { rows } = main({
    batches: [
      { feed: "A", rows: A.jobs },
      { feed: "B", rows: B.listings },
    ],
  });
  expect(rows).toHaveLength(5);
  expect(rows[0]).toMatchObject({
    key: "A:A-101",
    title: "Platform Engineering Intern",
    type: "internship",
    canonicalUrl: "https://northstar.example/jobs/NS-17",
    sourceUrl: A.jobs[0]?.url,
    raw: A.jobs[0],
  });
  expect(rows[4]).toMatchObject({
    key: "B:B-202",
    eligibility: null,
    issues: ["eligibility"],
  });
});
test("preserve case-sensitive paths and meaningful parameters", () => {
  const url = "https://EXAMPLE.org/Job?utm_campaign=x&id=One&fbclid=y&cohort=2";
  const { rows } = main({
    batches: [{ feed: "A", rows: [{ ...A.jobs[0], url }] }],
  });
  expect(rows[0]).toMatchObject({
    canonicalUrl: "https://example.org/Job?cohort=2&id=One",
    sourceUrl: url,
  });
});
test("isolate invalid rows, collisions and unsafe URLs", () => {
  const { rows } = main({
    batches: [
      {
        feed: "A",
        rows: [null, { ...A.jobs[0], url: "javascript:alert(1)" }, A.jobs[0]],
      },
      { feed: "B", rows: [{ ...B.listings[0], key: "A-101" }] },
    ],
  });
  expect(new Set(rows.map((r) => r.key)).size).toBe(4);
  expect(rows[0]?.issues).toContain("sourceId");
  expect(rows[1]?.sourceUrl).toBeNull();
  expect(rows[1]?.issues).toContain("duplicateId");
  expect(rows[2]?.issues).toContain("duplicateId");
  expect(rows[3]?.issues).not.toContain("duplicateId");
});
