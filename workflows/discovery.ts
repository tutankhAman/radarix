import type { Action, Evidence } from "../src/discovery/contracts";

import type { DescriptionEvidence } from "../src/discovery/evidence";

export const requirements = [
  "degree",
  "branch",
  "enrollment",
  "skills",
  "experience",
  "authorization",
] as const;
const questionsByField = [
  "Do you meet the degree requirement?",
  "Is your field of study accepted?",
  "Do you meet the enrollment requirements?",
  "Do you have the required skills?",
  "Do you meet the experience requirement?",
  "Do you have the required work authorization?",
];
export type Fact = {
  identity: number;
  region: Evidence;
  cohort: Evidence | number;
  closing?: DescriptionEvidence["closing"];
  checks?: number;
  conflict?: boolean;
  state?: DescriptionEvidence["state"];
  day?: number | null;
  deadline: number | null;
  expiry: number | null;
  published: number;
  skills: number;
};
export type Facts = {
  v?: 2;
  profileBit?: 1 | 2;
  now: number;
  health: boolean[];
  rows: Fact[];
};
export type Decision = {
  index: number;
  action: Action;
  reasons: string[];
  score: number | null;
  duplicateOf: number | null;
};
export function main({ facts }: { facts: string }) {
  const { rows, now, health, v, profileBit }: Facts = JSON.parse(facts);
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
    const uncertain =
      v === 2 &&
      (row.state !== "read" || row.conflict || row.closing === "conflict");
    // A day without a timezone has certainly ended only after midnight at UTC-12.
    const pastDay =
      row.closing === "date" &&
      row.day != null &&
      row.day + 36 * 3600000 <= now;
    if (
      !uncertain &&
      ((row.deadline !== null && row.deadline <= now) || pastDay)
    )
      return result("expired", "The application deadline has passed.");
    if (row.region === "no")
      return result(
        "excluded",
        "Location restrictions exclude this search region.",
      );
    if (uncertain)
      return result(
        "review",
        row.state === "missing"
          ? "No usable description was supplied. Check the original listing."
          : row.state === "truncated"
            ? "Only part of the description could be checked. Verify the original requirements."
            : "The description contains ambiguous or conflicting requirements. Verify them with the employer.",
      );
    const cohort =
      typeof row.cohort === "number"
        ? profileBit === undefined
          ? "unknown"
          : row.cohort & profileBit
            ? "yes"
            : "no"
        : row.cohort;
    if (cohort === "no")
      return result(
        "excluded",
        "The selected graduation year is outside the stated cohorts.",
      );
    const questions = [];
    if (row.region !== "yes")
      questions.push("Can you work from your location?");
    if (cohort !== "yes")
      questions.push("Does the employer accept your graduation year?");
    if (v === 2) {
      questionsByField.forEach((question, i) => {
        if ((row.checks ?? 0) & (1 << i)) questions.push(question);
      });
      if (row.closing === "date")
        questions.push(
          "What time and time zone does the application close in?",
        );
      else if (row.closing === "rolling" || row.closing === "unknown") {
        const reason =
          row.closing === "rolling"
            ? "Applications are rolling. Check that the role is still open."
            : "No application deadline was found. Confirm that applications are open.";
        if (!questions.length)
          return result(
            "likely",
            "Your graduation year and location match.",
            reason,
          );
        questions.push(reason);
      } else if (row.deadline === null || row.closing !== "instant")
        questions.push("What is the application deadline?");
    } else if (row.deadline === null)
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
    likely: 0.5,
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
      policyVersion: v === 2 ? "discovery-v2" : "discovery-v1",
      status,
      decisions,
      digest:
        status === "unavailable"
          ? "Neither source returned usable coverage."
          : `${rows.length} listings checked · ${count("confirmed")} confirmed · ${v === 2 ? `${count("likely")} likely · ` : ""}${count("review")} need verification`,
    },
  };
}
