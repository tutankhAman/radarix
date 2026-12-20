import { expect, test } from "vitest";
import { report } from "../../scripts/rubric-report";

test("incomplete groups block a subtotal and a skipped assertion is not a pass", () => {
  const result = report([
    { title: "[duplicates] duplicate · one", status: "passed" },
    { title: "[duplicates] duplicate · two", status: "skipped" },
  ]);
  expect(result.groups.duplicates).toMatchObject({
    applicable: 2,
    passed: ["[duplicates] duplicate · one"],
    failed: ["[duplicates] duplicate · two"],
  });
  expect(result.subtotal).toBeNull();
  expect(result.untested).toContain("ranking");
});

test("availability cannot earn a subtotal without timeout and malformed payload checks", () => {
  const result = report(
    [
      "[fields] source fields · test",
      "[duplicates] duplicate · test",
      "[deadlines] deadline · test",
      "[eligibility] year · test",
      "[review] review · test",
      "[ranking] rank · test",
      "[availability:feed-a-down] source status",
      "[availability:feed-b-down] source status",
      "[availability:both-down] source status",
      "[availability:empty] source status",
    ].map((title) => ({ title, status: "passed" })),
  );
  expect(result.untested).toContain("availability");
  expect(result.subtotal).toBeNull();
});
