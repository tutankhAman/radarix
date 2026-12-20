import { z } from "zod";
import { type Discovery, sources } from "../contracts";
import { safeLink } from "../providers/links";

const instant = z.iso.datetime({ offset: true });
const source = z.enum(sources);
const count = z.int().nonnegative();
const lead = z
  .object({
    source,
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
    action: z.enum(["confirmed", "review", "expired", "excluded", "duplicate"]),
    reasons: z.array(z.string()),
    score: z.number().nullable(),
    duplicateOf: z.string().nullable(),
  })
  .refine((item) => safeLink(item.source, item.url));
const coverage = z.object({
  source,
  checkedAt: instant,
  status: z.enum(["ok", "empty", "failed", "throttled", "stale", "rejected"]),
  truncated: z.boolean(),
  rejected: count,
  expired: count.default(0),
  expiring: count.default(0),
  omitted: count.default(0),
  pagesRead: count.max(4).optional(),
  pageFailure: z.enum(["throttled", "failed", "rejected"]).optional(),
  internshipFailure: z.enum(["throttled", "failed", "rejected"]).optional(),
  overlaps: count.default(0),
  retryAfter: count.nullable(),
});
const envelope = z.object({
  result: z.object({
    requestId: z.uuid(),
    runId: z.uuid(),
    profileId: z.enum(["class-2027", "class-2028"]),
    scope: z.enum(["india", "worldwide"]),
    observedAt: instant,
    validUntil: instant,
    policyVersion: z.string(),
    status: z.enum(["complete", "partial", "unavailable"]),
    coverage: z.array(coverage).length(sources.length),
    leads: z.array(lead),
    digest: z.string(),
  }),
});
export function parseDiscovery(value: unknown): Discovery | null {
  const parsed = envelope.safeParse(value);
  if (!parsed.success) return null;
  const result = parsed.data.result;
  if (new Set(result.coverage.map((c) => c.source)).size !== sources.length)
    return null;
  if (result.status === "unavailable" && result.leads.length) return null;
  const active = new Set(
    result.coverage.filter((c) => c.status === "ok").map((c) => c.source),
  );
  const ids = new Set(result.leads.map((item) => item.id));
  if (ids.size !== result.leads.length) return null;
  if (
    result.leads.some(
      (item) =>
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
