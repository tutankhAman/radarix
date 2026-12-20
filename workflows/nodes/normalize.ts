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

export function main({ batches }: { batches: Batch[] }) {
  const records = batches.flatMap(({ feed, rows }) =>
    rows.map((row) => adapt(feed, row)),
  );
  const counts = new Map<string, number>();
  const offsets = { A: 0, B: 0 };
  const rows = records.map((record) => {
    const { feed, sourceId } = record;
    const index = offsets[feed]++;
    const id =
      sourceId === null ? `missing:${feed}:${index}` : `${feed}:${sourceId}`;
    const occurrence = (counts.get(id) ?? 0) + 1;
    counts.set(id, occurrence);
    return { ...record, key: id, occurrence };
  });
  for (const row of rows) {
    if ((counts.get(row.key) ?? 0) > 1) {
      row.issues.push("duplicateId");
      row.key = `collision:${row.occurrence}:${row.key}`;
    }
  }
  return { rows };
}
export type Listing = ReturnType<typeof main>["rows"][number];
