import { z } from "zod";
import { cohorts, type Discovery, sources } from "../contracts";
import { fields } from "../evidence";
import { safeLink } from "../providers/links";

const instant = z.iso.datetime({ offset: true });
const source = z.enum(sources);
const count = z.int().nonnegative();
const finding = z.strictObject({
  field: z.enum(fields),
  value: z.string().min(1).max(120),
  quote: z.string().min(1).max(200),
  strength: z.enum(["required", "preferred", "explicit", "unclear"]),
});
const details = z.strictObject({
  state: z.enum(["read", "missing", "truncated"]),
  closing: z.enum(["instant", "date", "rolling", "unknown", "conflict"]),
  date: z.iso.date().nullable(),
  open: z.boolean(),
  conflict: z.boolean(),
  findings: z.array(finding).max(12),
});
const lead = z
  .object({
    source,
    details: details.optional(),
    id: z.string().min(1),
    company: z.string(),
    title: z.string(),
    location: z.string(),
    url: z.string(),
    publishedAt: instant,
    expiresAt: instant.nullable(),
    deadline: instant.nullable(),
    region: z.enum(["yes", "no", "unknown"]),
    cohorts: z.array(z.int()).nullable(),
    skills: z.array(z.string()),
    role: z.enum(["internship", "entry-level", "junior"]),
    action: z.enum([
      "confirmed",
      "likely",
      "review",
      "expired",
      "excluded",
      "duplicate",
    ]),
    reasons: z.array(z.string()),
    score: z.number().nullable(),
    duplicateOf: z.string().nullable(),
  })
  .refine((item) => safeLink(item.source, item.url))
  .refine((row) => row.action === "confirmed" || row.score === null)
  .refine(
    (row) =>
      !row.details ||
      ((row.details.closing === "instant") === (row.deadline !== null) &&
        (row.details.closing === "date") === (row.details.date !== null) &&
        (row.details.state !== "missing" || !row.details.findings.length)),
  );
const coverage = z.object({
  source,
  checkedAt: instant,
  status: z.enum(["ok", "empty", "failed", "throttled", "stale", "rejected"]),
  truncated: z.boolean(),
  rejected: count,
  expired: count.default(0),
  expiring: count.default(0),
  omitted: count.default(0),
  pagesRead: count.max(100).optional(),
  missingBoards: count.max(100).optional(),
  refreshFailure: z.enum(["failed", "throttled"]).optional(),
  pageFailure: z.enum(["throttled", "failed", "rejected"]).optional(),
  internshipFailure: z.enum(["throttled", "failed", "rejected"]).optional(),
  overlaps: count.default(0),
  retryAfter: count.nullable(),
});
const envelope = z.object({
  result: z.object({
    previous: z
      .strictObject({
        checkedAt: instant,
        items: z
          .array(
            z.strictObject({
              company: z.string(),
              title: z.string(),
              location: z.string(),
              expiresAt: instant,
              url: z.string().refine((value) => safeLink("himalayas", value)),
            }),
          )
          .min(1)
          .max(80),
      })
      .optional(),
    requestId: z.uuid(),
    runId: z.uuid(),
    profileId: z.enum(cohorts),
    scope: z.enum(["india", "worldwide"]),
    observedAt: instant,
    validUntil: instant,
    policyVersion: z.string(),
    status: z.enum(["complete", "partial", "unavailable"]),
    coverage: z.array(coverage).max(sources.length),
    leads: z.array(lead),
    digest: z.string(),
  }),
});
export function parseDiscovery(value: unknown): Discovery | null {
  const parsed = envelope.safeParse(value);
  if (!parsed.success) return null;
  const result = parsed.data.result;
  const covered = new Set(result.coverage.map((c) => c.source));
  if (covered.size !== result.coverage.length) return null;
  // Previously saved searches used only the original two feeds.
  const legacy =
    covered.size === 2 && covered.has("jobicy") && covered.has("himalayas");
  if (!legacy && covered.size !== sources.length) return null;
  if (result.status === "unavailable" && result.leads.length) return null;
  if (result.previous) {
    const checked = Date.parse(result.previous.checkedAt);
    const end = Date.parse(result.validUntil);
    if (
      !result.coverage.some(
        (c) => c.source === "himalayas" && c.status === "stale",
      ) ||
      checked > Date.parse(result.observedAt) ||
      checked + 86400000 <= end ||
      result.previous.items.some((i) => Date.parse(i.expiresAt) <= end)
    )
      return null;
  }
  const active = new Set(
    result.coverage.filter((c) => c.status === "ok").map((c) => c.source),
  );
  const ids = new Set(result.leads.map((item) => item.id));
  if (ids.size !== result.leads.length) return null;
  if (
    result.leads.some(
      (item) =>
        (result.policyVersion === "discovery-v2" && !item.details) ||
        (item.action === "likely" && !item.details) ||
        !active.has(item.source) ||
        !item.id.startsWith(`${item.source}:`) ||
        (item.action === "duplicate" &&
          (!item.duplicateOf ||
            !ids.has(item.duplicateOf) ||
            item.duplicateOf === item.id)),
    )
  )
    return null;
  return result;
}
