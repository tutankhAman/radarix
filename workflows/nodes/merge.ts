import { instant } from "./instant";
import type { Listing } from "./normalize";

type Reason = "roleId" | "url" | "fields";
type Group = {
  members: Listing[];
  roleId: string | null;
  disputed: boolean;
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
  const owners = new Map<string, Group>();
  const reasons = new Map<string, Reason>();
  const order = new Map(ordered.map((row, i) => [row.key, i]));
  const position = (row: Listing) => order.get(row.key) ?? Infinity;
  const prepared = ordered.map((row) => {
    owners.set(row.key, {
      members: [row],
      roleId: row.roleId,
      disputed: false,
    });
    return { row, keys: new Map(keys(row)) };
  });

  // Resolve every stronger signal across both sources before considering the next.
  for (const kind of ["roleId", "url", "fields"] as const) {
    const buckets = new Map<string, Listing[]>();
    for (const entry of prepared) {
      const key = entry.keys.get(kind);
      if (!key) continue;
      const bucket = buckets.get(key);
      if (bucket) bucket.push(entry.row);
      else buckets.set(key, [entry.row]);
    }
    for (const bucket of buckets.values()) {
      if (bucket.length < 2) continue;
      const groups = new Set<Group>();
      const ids = new Set<string>();
      for (const row of bucket) {
        const group = owners.get(row.key);
        if (!group) continue;
        groups.add(group);
        if (group.roleId) ids.add(group.roleId);
      }
      if (groups.size < 2) continue;
      const disputed = [...groups].some((group) => group.disputed);
      if (ids.size > 1 || (kind === "fields" && disputed)) {
        for (const group of groups)
          if (kind === "url" || !group.roleId) group.disputed = true;
        continue;
      }
      const members = [...groups]
        .flatMap((group) => group.members)
        .sort((a, b) => position(a) - position(b));
      const joined: Group = {
        members,
        disputed,
        roleId: ids.values().next().value ?? null,
      };
      for (const group of groups) {
        const head = group.members[0];
        if (head && head !== members[0]) reasons.set(head.key, kind);
      }
      for (const row of members) owners.set(row.key, joined);
    }
  }
  const merged: { key: string; canonicalId: string; reason: Reason }[] = [];
  const records = ordered.flatMap((chosen) => {
    const group = owners.get(chosen.key);
    if (!group || group.members[0] !== chosen) return [];
    const { members } = group;
    const conflicts = [...chosen.issues];
    if (group.disputed) conflicts.push("identity");
    for (const field of ["type", "eligibility", "deadline", "title"] as const) {
      const values = new Set(
        members.map((row) => fact(row, field)).filter((value) => value != null),
      );
      if (values.size > 1 && !conflicts.includes(field)) conflicts.push(field);
    }
    for (const member of members.slice(1)) {
      const reason = reasons.get(member.key);
      if (!reason) throw Error("Missing match evidence");
      merged.push({ key: member.key, canonicalId: chosen.key, reason });
    }
    const mirror = members[1];
    const reason = mirror ? reasons.get(mirror.key) : "unique";
    return [
      {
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
      },
    ];
  });
  return {
    records,
    merged,
    inputCount: rows.length,
    distinctCount: records.length,
  };
}
