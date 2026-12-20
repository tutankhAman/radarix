import { type Batch, type Feed, object } from "../../src/contracts/feed";
import { instant } from "./instant";

function text(value: unknown) {
  return typeof value === "string"
    ? value.trim().replace(/\s+/gu, " ") || null
    : null;
}
function link(value: unknown) {
  const sourceUrl = typeof value === "string" ? value.trim() : "";
  if (!/^https?:\/\//i.test(sourceUrl) || /[\s\\]/u.test(sourceUrl))
    return null;
  try {
    const url = new URL(sourceUrl);
    if (url.username || url.password) return null;
    for (const name of [...url.searchParams.keys()]) {
      if (
        /^(utm_(source|medium|campaign|term|content|id)|fbclid|gclid)$/i.test(
          name,
        )
      )
        url.searchParams.delete(name);
    }
    url.searchParams.sort();
    return { sourceUrl, canonicalUrl: url.href };
  } catch {
    return null;
  }
}

function adapt(feed: Feed, raw: unknown) {
  const row = object(raw) ? raw : {};
  const a = feed === "A";
  const url = link(a ? row.url : row.link);
  const fields = {
    sourceId: text(a ? row.id : row.key),
    title: text(a ? row.title : row.name),
    organizer: text(a ? row.organization : row.host),
    type: text(a ? row.kind : row.category)?.toLowerCase() ?? null,
    deadline: text(a ? row.closes : row.applyBy),
    eligibility: text(a ? row.years : row.eligible),
    sourceUrl: url?.sourceUrl ?? null,
  };
  const issues = Object.entries(fields)
    .filter(([, v]) => v === null)
    .map(([k]) => k);
  if (fields.deadline && instant(fields.deadline) === null)
    issues.push("deadline");
  return {
    ...fields,
    feed,
    raw,
    issues,
    roleId: text(a ? row.role : row.posting),
    cohort: text(row.cohort),
    location: text(row.location),
    canonicalUrl: url?.canonicalUrl ?? null,
  };
}

function compare(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function evidenceKey(raw: unknown) {
  return (
    JSON.stringify(raw, (_, value: unknown) => {
      if (!object(value)) return value;
      return Object.fromEntries(
        Object.entries(value).sort(([a], [b]) => compare(a, b)),
      );
    }) ?? "null"
  );
}

export function main({ batches }: { batches: Batch[] }) {
  const records = batches.flatMap(({ feed, rows }) =>
    rows.map((row) => adapt(feed, row)),
  );
  const rows = records.map((record) => ({
    ...record,
    key:
      record.sourceId === null
        ? `missing:${record.feed}`
        : `${record.feed}:${record.sourceId}`,
    occurrence: 1,
  }));
  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    const group = groups.get(row.key);
    if (group) group.push(row);
    else groups.set(row.key, [row]);
  }
  for (const [key, group] of groups) {
    if (group.length === 1 && group[0]?.sourceId !== null) continue;
    // Snapshot-local ordinals follow evidence order, independent of feed ordering.
    const ordered = group.map((row) => ({
      row,
      evidence: evidenceKey(row.raw),
    }));
    ordered.sort((a, b) => compare(a.evidence, b.evidence));
    for (const [index, { row }] of ordered.entries()) {
      row.occurrence = index + 1;
      if (row.sourceId === null) row.key = `${key}:${index}`;
      else {
        row.issues.push("duplicateId");
        row.key = `collision:${row.occurrence}:${key}`;
      }
    }
  }
  return { rows };
}
export type Listing = ReturnType<typeof main>["rows"][number];
