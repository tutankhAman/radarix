import type { Dated, Decision } from "../../src/contracts/result";
import { profile } from "./policy";

function allowed(value: string, year: number) {
  if (/^20\d\d(?:,\s*20\d\d)*$/.test(value))
    return value.split(",").map(Number).includes(year);
  const match = /^(20\d\d)\s*[-–]\s*(20\d\d)$/.exec(value);
  if (!match || Number(match[1]) > Number(match[2])) return null;
  return year >= Number(match[1]) && year <= Number(match[2]);
}

export function main({
  dated,
  profileId,
}: {
  dated: Dated[];
  profileId: string;
}) {
  const { year } = profile(profileId);
  const decisions = dated.map(({ state, group }): Decision => {
    const fields: (
      | "deadline"
      | "eligibility"
      | "type"
      | "title"
      | "roleId"
      | "sourceUrl"
    )[] = ["deadline", "eligibility"];
    if (group.conflicts.includes("type")) fields.push("type");
    if (group.conflicts.includes("title")) fields.push("title");
    if (group.conflicts.includes("identity"))
      fields.push("roleId", "sourceUrl");
    const evidence = group.members.flatMap((m) =>
      fields.map((field) => ({
        key: m.key,
        sourceId: m.sourceId,
        field,
        observed: m[field],
      })),
    );
    const base = { group, evidence };
    const { chosen, conflicts } = group;
    if (state === "expired")
      return {
        ...base,
        state: "excluded",
        reasonCode: "EXPIRED",
        reason: "The deadline passed before the reference time.",
      };
    if (conflicts.some((c) => c === "duplicateId" || c === "identity"))
      return {
        ...base,
        state: "held",
        reasonCode: "SOURCE_CONFLICT",
        question: "Which organizer posting and ID identify this opportunity?",
      };
    if (state === "held")
      return {
        ...base,
        state: "held",
        reasonCode: "DEADLINE_UNCLEAR",
        question: "What is the confirmed closing date, time and time zone?",
      };
    if (!chosen.eligibility || conflicts.includes("eligibility")) {
      if (!chosen.eligibility)
        return {
          ...base,
          state: "held",
          reasonCode: "ELIGIBILITY_MISSING",
          question: "Which graduation years can apply?",
        };
      return {
        ...base,
        state: "held",
        reasonCode: "SOURCE_CONFLICT",
        question: "Which graduation years does the organizer confirm?",
      };
    }
    const match = allowed(chosen.eligibility, year);
    if (match === null)
      return {
        ...base,
        state: "held",
        reasonCode: "ELIGIBILITY_UNCLEAR",
        question: "Which graduation years and additional restrictions apply?",
      };
    if (!match)
      return {
        ...base,
        state: "excluded",
        reasonCode: "INELIGIBLE",
        reason: `Class of ${year} is outside the listed graduation years.`,
      };
    if (conflicts.length)
      return {
        ...base,
        state: "held",
        reasonCode: "INCOMPLETE",
        question: `Can the organizer confirm these fields — ${conflicts.join(", ")}?`,
      };
    return { ...base, state: "eligible", year };
  });
  return { decisions };
}
