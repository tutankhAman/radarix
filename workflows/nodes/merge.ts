import { instant } from "./instant";
import type { Listing } from "./normalize";

type Reason = "roleId" | "url" | "fields";
type Group = {
  chosen: Listing;
  members: Listing[];
  conflicts: string[];
  reason: Reason | "unique";
  roleId: string | null;
};
function fold(value: string | null) {
  return value?.normalize("NFC").toLowerCase() ?? null;
}
function keys(row: Listing): [Reason, string][] {
  const { organizer, title, type, roleId, canonicalUrl, location, cohort } =
    row;
  if (!organizer || !row.sourceId || row.issues.includes("duplicateId"))
    return [];
  const scope = [fold(organizer), fold(location), fold(cohort)];
  const candidates: [Reason, string][] = [];
  if (roleId)
    candidates.push(["roleId", JSON.stringify(["id", ...scope, roleId])]);
  if (canonicalUrl)
    candidates.push(["url", JSON.stringify(["url", ...scope, canonicalUrl])]);
  if (title && type && (location || cohort))
    candidates.push([
      "fields",
      JSON.stringify(["fields", ...scope, fold(title), type]),
    ]);
  return candidates;
}
function fact(
  row: Listing,
  field: "deadline" | "eligibility" | "type" | "title",
) {
  const value = row[field];
  if (field === "deadline" && value) return instant(value) ?? value;
  if (field === "title")
    return fold(value)?.replace(/\binternship\b/g, "intern");
  return fold(value);
}
const demoPriority: Record<string, number> = { "A:A-101": 0, "B:B-201": 1 };
export function main({
  rows,
  priorities = demoPriority,
}: {
  rows: Listing[];
  priorities?: Record<string, number>;
}) {
  const rank = (row: Listing) => priorities[row.key] ?? 100;
  const ordered = [...rows].sort(
    (a, b) => rank(a) - rank(b) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
  );
  // Discover conflicting IDs before a higher-priority mirror can claim a weak key.
  const claims = new Map<string, string | null>();
  const prepared = ordered.map((row) => ({ row, candidates: keys(row) }));
  for (const { row, candidates } of prepared) {
    if (!row.roleId) continue;
    for (const [kind, key] of candidates) {
      if (kind === "roleId") continue;
      const previous = claims.get(key);
      claims.set(
        key,
        previous === undefined || previous === row.roleId ? row.roleId : null,
      );
    }
  }
  const groups: Group[] = [];
  const merged: { key: string; canonicalId: string; reason: Reason }[] = [];
  const index = new Map<string, Group | null>();
  for (const { row, candidates } of prepared) {
    const disputedUrl = candidates.some(
      ([kind, key]) => kind === "url" && claims.get(key) === null,
    );
    const disputedFields = candidates.some(
      ([kind, key]) => kind === "fields" && claims.get(key) === null,
    );
    let group: Group | undefined;
    let reason: Reason | "unique" = "unique";
    for (const [kind, key] of candidates) {
      if (claims.get(key) === null || (disputedUrl && kind === "fields"))
        continue;
      const hit = index.get(key);
      if (!hit || (row.roleId && hit.roleId && row.roleId !== hit.roleId))
        continue;
      group = hit;
      reason = kind;
      break;
    }
    if (!group || reason === "unique") {
      group = {
        chosen: row,
        members: [row],
        reason,
        roleId: row.roleId,
        conflicts: [...row.issues],
      };
      groups.push(group);
    } else {
      group.members.push(row);
      merged.push({ key: row.key, canonicalId: group.chosen.key, reason });
      group.roleId ??= row.roleId;
      if (group.reason === "unique") group.reason = reason;
      for (const field of [
        "type",
        "eligibility",
        "deadline",
        "title",
      ] as const) {
        const a = fact(group.chosen, field),
          b = fact(row, field);
        if (
          a != null &&
          b != null &&
          a !== b &&
          !group.conflicts.includes(field)
        )
          group.conflicts.push(field);
      }
    }
    if (
      (disputedUrl || (!row.roleId && disputedFields && reason === "unique")) &&
      !group.conflicts.includes("identity")
    )
      group.conflicts.push("identity");
    for (const [, key] of candidates) {
      if (!index.has(key)) index.set(key, group);
      else if (index.get(key) !== group) index.set(key, null);
    }
  }
  const records = groups.map(({ chosen, members, conflicts, reason }) => ({
    canonicalId: chosen.key,
    chosen,
    members,
    memberIds: members.map((m) => m.key),
    reason,
    conflicts,
    selection:
      members.length === 1
        ? "single source"
        : members.some((m) => rank(m) === rank(chosen) && m !== chosen)
          ? "stable source key"
          : "source priority",
    reviewRequired: conflicts.length > 0,
  }));
  return {
    records,
    merged,
    inputCount: rows.length,
    distinctCount: records.length,
  };
}
