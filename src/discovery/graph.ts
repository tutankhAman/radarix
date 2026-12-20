import { z } from "zod";
import { type Facts, main, requirements } from "../../workflows/discovery";
import type { Coverage, Discovery, Lead, Listing, Profile } from "./contracts";

function cohortMask(row: Listing, year: number) {
  if (row.details?.open) return 3;
  if (!row.cohorts?.length) return "unknown" as const;
  if (year !== 2027 && year !== 2028)
    return row.cohorts.includes(year) ? ("yes" as const) : ("no" as const);
  return (
    (row.cohorts.includes(2027) ? 1 : 0) | (row.cohorts.includes(2028) ? 2 : 0)
  );
}
function evidence(row: Listing) {
  const data = row.details;
  const checks = requirements.reduce(
    (mask, field, i) =>
      data?.findings.some(
        (f) =>
          f.field === field &&
          (f.strength === "required" || f.strength === "unclear"),
      )
        ? mask | (1 << i)
        : mask,
    0,
  );
  return {
    state: data?.state ?? "missing",
    checks,
    conflict: data?.conflict ?? false,
    closing: data?.closing ?? "unknown",
    day: data?.closing === "date" && data.date ? Date.parse(data.date) : null,
  };
}
function encode(
  rows: Listing[],
  coverage: Coverage[],
  profile: Profile,
  now: number,
  legacy: boolean,
) {
  const year = Number(profile.slice(-4));
  const facts: Facts = {
    ...(legacy ? {} : { v: 2, profileBit: year === 2027 ? 1 : 2 }),
    now,
    health: coverage.flatMap((c) =>
      c.internshipFailure ||
      c.pageFailure ||
      c.refreshFailure ||
      (c.missingBoards && c.pagesRead)
        ? [true, false]
        : [c.status === "ok" || c.status === "empty"],
    ),
    rows: rows.map((row) => ({
      identity: rows.findIndex(
        (other) => other.id === row.id || other.url === row.url,
      ),
      region: row.region,
      ...(legacy ? {} : evidence(row)),
      cohort: !legacy
        ? cohortMask(row, year)
        : row.cohorts === null
          ? "unknown"
          : row.cohorts.includes(year)
            ? "yes"
            : "no",
      deadline: row.deadline ? Date.parse(row.deadline) : null,
      expiry: row.expiresAt ? Date.parse(row.expiresAt) : null,
      published: Date.parse(row.publishedAt),
      skills: ["typescript", "sql", "python"].filter((s) =>
        row.skills.includes(s),
      ).length,
    })),
  };
  return JSON.stringify(facts);
}
const terminal = z.object({
  id: z.uuid(),
  status: z.literal("succeeded"),
  error: z.literal("").nullish(),
  outputs: z.object({
    result: z.strictObject({
      policyVersion: z.enum(["discovery-v1", "discovery-v2"]),
      status: z.enum(["complete", "partial", "unavailable"]),
      digest: z.string(),
      decisions: z
        .array(
          z.strictObject({
            index: z.int(),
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
            duplicateOf: z.int().nullable(),
          }),
        )
        .max(80),
    }),
  }),
});
export async function evaluate(
  key: string,
  rows: Listing[],
  coverage: Coverage[],
  profile: Profile,
  now: number,
  legacy = false,
) {
  const variables = { facts: encode(rows, coverage, profile, now, legacy) };
  if (variables.facts.length > 24000 || rows.length > 80)
    throw Error("Discovery input exceeds workflow limits");
  const response = await fetch("https://cloud.xpectrum.dev/v1/runs", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(25000),
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      user: "sprout-discovery",
      stream: false,
      variables,
    }),
  });
  if (!response.ok) throw Error("Unavailable");
  const {
    id,
    outputs: { result },
  } = terminal.parse(await response.json());
  // Parse both sides into schema order so key order cannot change the comparison.
  const expected = terminal.shape.outputs.parse(main(variables)).result;
  if (JSON.stringify(result) !== JSON.stringify(expected))
    throw Error("Unverified result");
  const leads = result.decisions.map(
    ({ index, duplicateOf, ...decision }): Lead => {
      const row = rows[index];
      if (!row) throw Error("Missing lead");
      return {
        ...row,
        ...decision,
        duplicateOf:
          duplicateOf === null ? null : (rows[duplicateOf]?.id ?? null),
      };
    },
  );
  return {
    runId: id,
    policyVersion: result.policyVersion,
    status: result.status,
    digest: result.digest,
    leads,
  } satisfies Pick<
    Discovery,
    "runId" | "policyVersion" | "status" | "digest" | "leads"
  >;
}
