import type { Lead, Profile } from "../contracts";
import type { Fact, Report } from "./schema";

export const emptyProfile = {
  degree: "",
  field: "",
  stage: "",
  skills: "",
  years: "",
  permission: "",
};
export type Student = typeof emptyProfile;
export const names = {
  degree: "Degree",
  field: "Field of study",
  skill: "Skill",
  experience: "Experience",
  enrolled: "Enrolled",
  final: "Final year",
  penultimate: "Penultimate year",
  graduate: "Recent graduate",
  cohort: "Class",
  deadline: "Application window",
  authorization: "Work authorization",
  other: "Other condition",
};
const aliases = [
  ["bachelor", "bachelors", "btech", "bsc", "bs", "beng", "undergraduate"],
  ["master", "masters", "mtech", "msc", "ms"],
  ["computer science", "cs", "cse"],
  ["javascript", "js"],
  ["typescript", "ts"],
  ["postgres", "postgresql"],
];
function canonical(value: string) {
  const key = value
    .toLowerCase()
    .trim()
    .replace(/[.‘’']/g, "")
    .replace(/^(?:a |an )/, "")
    .replace(/ degree$/, "");
  return aliases.find((g) => g.includes(key))?.[0] ?? key;
}
type Signal = "Overlap" | "Different" | "Check";
function signal(f: Fact, profile: Student, year: Profile): Signal {
  const { kind, value } = f;
  if (
    kind === "deadline" ||
    kind === "other" ||
    (f.level === "unclear" && kind !== "skill") ||
    /\b(no|not|except|without|cannot|only if|unless|ineligible|excluding|before|after)\b|n['’]t\b/i.test(
      f.quote,
    )
  )
    return "Check";
  const compare = (matches: boolean) => (matches ? "Overlap" : "Different");
  switch (kind) {
    case "cohort":
      return compare(year.endsWith(value));
    case "authorization":
      return profile.permission === "yes" &&
        /\b(?:work in India|Indian work permit|India work authorization)\b/i.test(
          f.quote,
        ) &&
        /authori[sz]ed to work|right to work|work permit/i.test(f.quote)
        ? "Overlap"
        : "Check";
    case "enrolled":
      if (
        profile.stage === "graduate" &&
        /\b(?:recent )?graduates?\b/i.test(f.quote)
      )
        return "Check";
      return profile.stage ? compare(profile.stage !== "graduate") : "Check";
    case "penultimate":
    case "final":
    case "graduate":
      if (
        kind === "graduate" &&
        profile.stage !== "graduate" &&
        /\bstudents?\b/i.test(f.quote)
      )
        return "Check";
      if (profile.stage === "enrolled" && kind !== "graduate") return "Check";
      return profile.stage ? compare(profile.stage === kind) : "Check";
    case "experience": {
      if (
        !profile.years ||
        !/^(?:0|[1-9]\d?)$/.test(profile.years) ||
        /up to|less than|more than|at most|maximum|under /i.test(f.quote)
      )
        return "Check";
      const [lo, hi] = value
        .replace("+", "")
        .split(/[-–]|to/i)
        .map(Number);
      return compare(
        Number(profile.years) >= (lo ?? Infinity) &&
          (hi === undefined || Number(profile.years) <= hi),
      );
    }
    case "degree":
    case "field":
    case "skill": {
      const entries = (kind === "skill" ? profile.skills : profile[kind])
        .split(",")
        .map(canonical)
        .filter(Boolean);
      return entries.includes(canonical(value)) ? "Overlap" : "Check";
    }
  }
}
export function assess(
  lead: Lead,
  report: Report,
  student: Student,
  year: Profile,
) {
  const fragments = report.facts.flatMap((f) =>
    f.kind === "skill"
      ? f.value
          .split(/\s+(?:or|and)\s+|,\s*/i)
          .map((value) => value.trim())
          .filter(Boolean)
          .map((value) => ({ ...f, value }))
      : [f],
  );
  const distinct = [
    ...new Map(fragments.map((f) => [JSON.stringify(f), f])).values(),
  ];
  const findings = distinct.map((f) => ({
    ...f,
    signal: signal(f, student, year),
  }));
  const matches = new Set(
    findings
      .filter((f) => f.signal === "Overlap")
      .map((f) => (f.kind === "skill" ? canonical(f.value) : f.kind)),
  ).size;
  const blocker = findings.some(
    (f) =>
      f.level === "required" &&
      f.signal === "Different" &&
      !findings.some(
        (other) =>
          other.kind === f.kind &&
          other.level === "required" &&
          other.quote === f.quote &&
          other.signal === "Overlap",
      ),
  );
  const checks = [
    ...new Set(
      findings
        .filter(
          (f) =>
            f.level === "unclear" ||
            (f.level !== "preferred" && f.signal !== "Overlap"),
        )
        .map((f) => names[f.kind]),
    ),
  ];
  const incomplete =
    report.partial ||
    checks.length > 0 ||
    lead.region !== "yes" ||
    lead.details?.state !== "read" ||
    lead.details.conflict;
  return { findings, matches, blocker, incomplete, checks };
}
