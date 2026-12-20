import { policy } from "../../workflows/nodes/policy";
import type { Run } from "../archive/api";
import { campusIds, type rank } from "../onboarding/catalog";
import type { Saved } from "../onboarding/profile";

export type Match = ReturnType<typeof rank>[number];
export const reference = Date.parse(policy.referenceTime);
export const day = 86400000;
export const date = (value: number | string) =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  });
export const closing = (entry: Match) =>
  Date.parse(entry.job.deadline) - reference <= 3 * day;
export type SampleDay = {
  at: number;
  raw: number;
  unique: number;
  matched: number;
  partial: boolean;
  unavailable: boolean;
  simulated: boolean;
};
export function timeline(run?: Run): SampleDay[] {
  return Array.from({ length: 30 }, (_, i) => {
    const at = reference - (29 - i) * day;
    if (i === 29 && run)
      return {
        at,
        raw: run.inputCount,
        unique: run.distinctCount,
        matched: run.shortlist.length,
        partial: run.status === "partial",
        unavailable: run.status === "unavailable",
        simulated: false,
      };
    const partial = i === 8 || i === 18;
    const raw = partial
      ? 21
      : Math.round(
          33 + i * 0.47 + 6 * Math.sin(i * 1.37) + 4 * Math.cos(i * 0.69),
        );
    const unique = raw - 3 - ((i * 13) % 7);
    const matched = unique - 7 - ((i * 17) % 6);
    return {
      at,
      raw,
      unique,
      matched,
      partial,
      unavailable: false,
      simulated: true,
    };
  });
}
export function changes(current: Run, previous: Run) {
  const key = (r: Run) => new Set(r.shortlist.map((x) => x.canonicalId));
  const before = key(previous),
    after = key(current);
  return {
    added: current.shortlist.filter((x) => !before.has(x.canonicalId)),
    removed: previous.shortlist.filter((x) => !after.has(x.canonicalId)),
  };
}
export function matchesSnapshot(data: Saved, r: Run) {
  if (r.caseId !== "multiple-match" || r.status !== data.status) return false;
  const ids = campusIds(r);
  return (
    ids.length === data.ids.length && data.ids.every((id) => ids.includes(id))
  );
}

export function fullOverlap(
  { missing, job, reasons }: Match,
  p: Saved["profile"],
) {
  const city = p.city.trim().toLowerCase();
  return (
    missing.length === 0 &&
    (!city || job.city?.toLowerCase() === city) &&
    (!p.field || reasons.includes(p.field)) &&
    p.skills.every((skill) =>
      job.skills.some((value) => value.toLowerCase() === skill.toLowerCase()),
    )
  );
}
