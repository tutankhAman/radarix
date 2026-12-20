import { expect, test } from "vitest";
import { report } from "../../scripts/rubric-report";

test("incomplete groups block a subtotal and a skipped assertion is not a pass", () => {
  const result = report([
    { title: "duplicate · one", status: "passed" },
    { title: "duplicate · two", status: "skipped" },
  ]);
  expect(result.groups.duplicates).toMatchObject({
    applicable: 2,
    passed: ["duplicate · one"],
    failed: ["duplicate · two"],
  });
  expect(result.subtotal).toBeNull();
  expect(result.untested).toContain("ranking");
});
