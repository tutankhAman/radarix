const checks = [
  "fields",
  "duplicates",
  "deadlines",
  "eligibility",
  "review",
  "ranking",
  "availability",
] as const;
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
  for (const name of checks) {
    const cases = tests.filter(
      (t) =>
        t.title.startsWith(`[${name}] `) || t.title.startsWith(`[${name}:`),
    );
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
          (id) =>
            !cases.some((t) => t.title.startsWith(`[availability:${id}] `)),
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
