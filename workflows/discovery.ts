import type { Action, Evidence } from "../src/discovery/contracts";

export type Fact = {
  identity: number;
  region: Evidence;
  cohort: Evidence;
  deadline: number | null;
  expiry: number | null;
  published: number;
  skills: number;
};
export type Facts = { now: number; health: boolean[]; rows: Fact[] };
export type Decision = {
  index: number;
  action: Action;
  reasons: string[];
  score: number | null;
  duplicateOf: number | null;
};
export function main({ facts }: { facts: string }) {
  const { rows, now, health }: Facts = JSON.parse(facts);
  const decisions = rows.map((row, index): Decision => {
    const first = rows.findIndex((other) => row.identity === other.identity);
    const result = (action: Action, ...reasons: string[]): Decision => ({
      index,
      action,
      reasons,
      score: action === "confirmed" ? Math.round((row.skills * 100) / 3) : null,
      duplicateOf: action === "duplicate" ? first : null,
    });
    if (index !== first)
      return result("duplicate", "Same posting as another source record.");
    if (
      rows.some(
        (other) =>
          other.identity === row.identity &&
          JSON.stringify(other) !== JSON.stringify(row),
      )
    )
      return result(
        "review",
        "The posting has conflicting evidence. Which details are current?",
      );
    if (row.expiry !== null && row.expiry <= now)
      return result("expired", "The board listing has expired.");
    if (row.deadline !== null && row.deadline <= now)
      return result("expired", "The application deadline has passed.");
    if (row.region === "no")
      return result(
        "excluded",
        "Location restrictions exclude this search region.",
      );
    if (row.cohort === "no")
      return result(
        "excluded",
        "The selected graduation year is outside the stated cohorts.",
      );
    const questions = [];
    if (row.region !== "yes")
      questions.push("Can you work from your location?");
    if (row.cohort !== "yes")
      questions.push("Does the employer accept your graduation year?");
    if (row.deadline === null)
      questions.push("What is the application deadline?");
    return questions.length
      ? result("review", ...questions)
      : result(
          "confirmed",
          `Location, cohort and deadline verified. ${row.skills} of 3 preferred skills match.`,
        );
  });
  const priority = {
    confirmed: 0,
    review: 1,
    excluded: 2,
    expired: 3,
    duplicate: 4,
  };
  decisions.sort(
    (a, b) =>
      priority[a.action] - priority[b.action] ||
      (b.score ?? 0) - (a.score ?? 0) ||
      (rows[b.index]?.published ?? 0) - (rows[a.index]?.published ?? 0) ||
      a.index - b.index,
  );
  const status = health.every(Boolean)
    ? "complete"
    : health.some(Boolean)
      ? "partial"
      : "unavailable";
  const count = (action: Action) =>
    decisions.filter((d) => d.action === action).length;
  return {
    result: {
      policyVersion: "discovery-v1",
      status,
      decisions,
      digest:
        status === "unavailable"
          ? "Neither source returned usable coverage."
          : `${rows.length} listings checked · ${count("confirmed")} confirmed · ${count("review")} need verification`,
    },
  };
}
