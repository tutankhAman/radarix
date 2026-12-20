const checks = {
  fields: /^source fields ·/,
  duplicates: /^duplicate ·/,
  deadlines: /^deadline ·|^invalid reference|^expired before/,
  eligibility: /^year ·|^profile changes/,
  review:
    /^review ·|^conflicting evidence|^synthetic reconciliation · missing-eligibility/,
  ranking:
    /^rank ·|^rounded contributions|^held and ineligible|^instructions in titles|^synthetic reconciliation · multiple-match/,
  availability: /^source status ·/,
};
const requiredAvailability = [
  "empty",
  "timeout",
  "payload",
  "feed-a-down",
  "feed-b-down",
  "both-down",
];
export function report(tests: { title: string; status: string }[]) {
  const groups: Record<
    string,
    { passed: string[]; failed: string[]; applicable: number }
  > = {};
  const untested: string[] = [];
  let total = 0;
  for (const [name, pattern] of Object.entries(checks)) {
    const cases = tests.filter((t) => pattern.test(t.title));
    const passed = cases
      .filter((t) => t.status === "passed")
      .map((t) => t.title);
    const failed = cases
      .filter((t) => t.status !== "passed")
      .map((t) => t.title);
    groups[name] = { applicable: cases.length, passed, failed };
    if (
      !cases.length ||
      (name === "availability" &&
        requiredAvailability.some(
          (id) => !cases.some((t) => t.title === `source status · ${id}`),
        ))
    )
      untested.push(name);
    else total += (10 * passed.length) / cases.length;
  }
  return {
    scope: "Local synthetic checks only",
    groups,
    untested,
    subtotal: untested.length ? null : Math.round(total * 100) / 100,
  };
}
