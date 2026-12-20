import { z } from "zod";
import {
  campusJobs,
  campusListings,
} from "../../../../fixtures/multiple-match";
import { main as context } from "../../../../workflows/nodes/context";

const text = z.string().trim().min(1).max(1024);
const url = z.url({ protocol: /^https$/ }).refine((value) => {
  const u = new URL(value);
  return !u.username && !u.password;
});
const evidence = z.strictObject({
  key: text,
  sourceId: text.nullable(),
  field: text,
  observed: text.nullable(),
});
const common = {
  key: text,
  sourceId: text.nullable(),
  canonicalId: text,
  title: text.nullable(),
  organizer: text.nullable(),
  type: text.nullable(),
  sourceUrl: url.nullable(),
  deadline: text.nullable(),
  eligibility: text.nullable(),
  evidence: z.array(evidence).min(1).max(100),
};
const points = z.number().min(0).max(100);
const ranked = z.strictObject({
  ...common,
  sourceId: text,
  title: text,
  organizer: text,
  type: text,
  sourceUrl: url,
  deadline: text,
  eligibility: text,
  year: z.int(),
  fitScore: points,
  whyItFits: text,
  reviewStatus: z.literal("clear"),
  action: z.literal("shortlisted"),
  contributions: z
    .array(z.strictObject({ rule: text, points, reason: text }))
    .min(1),
});
const omitted = {
  ...common,
  reason: text,
  fitScore: z.null(),
  whyItFits: z.null(),
};
const held = z.strictObject({
  ...omitted,
  action: z.literal("held"),
  reviewStatus: z.literal("held"),
  reasonCode: z.enum([
    "DEADLINE_UNCLEAR",
    "ELIGIBILITY_MISSING",
    "ELIGIBILITY_UNCLEAR",
    "SOURCE_CONFLICT",
    "INCOMPLETE",
  ]),
  question: text,
});
const excluded = z.strictObject({
  ...omitted,
  action: z.literal("excluded"),
  reviewStatus: z.literal("clear"),
  reasonCode: z.enum(["EXPIRED", "INELIGIBLE"]),
});
const merged = z.strictObject({
  ...omitted,
  action: z.literal("merged"),
  reviewStatus: z.literal("clear"),
  reasonCode: z.literal("DUPLICATE"),
});
const count = z.int().min(0).max(10000);
const resultSchema = z.strictObject({
  caseId: text,
  profileId: text,
  policyVersion: text,
  referenceTime: text,
  workflowVersion: z.literal("synthetic-decisions-v1"),
  runId: z.null(),
  requestId: z.null(),
  parentRunId: z.null(),
  archiveStatus: z.literal("not-configured"),
  status: z.enum(["complete", "partial", "unavailable"]),
  inputCount: count,
  distinctCount: count,
  records: z.array(
    z.discriminatedUnion("action", [ranked, excluded, held, merged]),
  ),
  shortlist: z.array(ranked),
  reviewQueue: z.array(held),
  omissions: z.array(z.discriminatedUnion("action", [excluded, held, merged])),
  feedErrors: z
    .array(
      z.strictObject({
        feed: z.enum(["A", "B"]),
        kind: z.enum(["transport", "http", "payload", "timeout"]),
        retries: z.union([z.literal(0), z.literal(1)]),
        message: text,
      }),
    )
    .max(2),
  digest: z.string().min(1).max(64000).nullable(),
  digestMode: z.enum(["model", "template", "skipped"]),
});
const runSchema = z.object({
  id: z.uuid(),
  status: z.enum(["succeeded", "partial-succeeded"]),
  error: z.literal("").nullish(),
  outputs: z.strictObject({ result: resultSchema }),
});

export function validateRun(data: unknown, caseId: string) {
  const {
    id,
    status,
    outputs: { result: r },
  } = runSchema.parse(data);
  const ctx = context({ caseId });
  const failures = new Set(r.feedErrors.map((e) => e.feed));
  const keys = new Set(r.records.map((row) => row.key));
  if (caseId === "multiple-match") {
    const expected = [
      ...(failures.has("A") ? [] : campusJobs.map((row) => `A:${row.id}`)),
      ...(failures.has("B") ? [] : campusListings.map((row) => `B:${row.key}`)),
    ];
    if (keys.size !== expected.length || expected.some((key) => !keys.has(key)))
      throw Error("Inconsistent campus feed version");
  }
  const same = (a: unknown, b: unknown) =>
    JSON.stringify(a) === JSON.stringify(b);
  if (
    r.caseId !== caseId ||
    r.profileId !== ctx.profileId ||
    r.policyVersion !== ctx.policyVersion ||
    r.referenceTime !== ctx.referenceTime ||
    failures.size !== r.feedErrors.length ||
    r.status !== ["complete", "partial", "unavailable"][failures.size] ||
    (status === "partial-succeeded" && !failures.size) ||
    (r.status === "unavailable") !== (r.digest === null) ||
    (r.digest === null) !== (r.digestMode === "skipped") ||
    (failures.size === 2 && r.inputCount !== 0) ||
    keys.size !== r.inputCount ||
    r.records.length !== r.inputCount ||
    r.records.some(
      (row) =>
        !keys.has(row.canonicalId) ||
        [...failures].some((feed) => row.key.startsWith(`${feed}:`)),
    ) ||
    r.distinctCount !==
      r.records.filter((row) => row.action !== "merged").length ||
    !same(r.records, [...r.shortlist, ...r.omissions]) ||
    !same(
      r.reviewQueue,
      r.omissions.filter((row) => row.action === "held"),
    )
  )
    throw Error("Inconsistent workflow output");
  return { ...r, runId: id };
}
