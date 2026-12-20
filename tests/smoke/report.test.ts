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

test("availability cannot earn a subtotal without timeout and malformed payload checks", () => {
  const result = report(
    [
      "source fields · test",
      "duplicate · test",
      "deadline · test",
      "year · test",
      "review · test",
      "rank · test",
      "source status · feed-a-down",
      "source status · feed-b-down",
      "source status · both-down",
      "source status · empty",
    ].map((title) => ({ title, status: "passed" })),
  );
  expect(result.untested).toContain("availability");
  expect(result.subtotal).toBeNull();
});
