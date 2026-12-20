import { z } from "zod";
import { type Facts, main } from "../../workflows/discovery";
import type { Coverage, Discovery, Lead, Listing, Profile } from "./contracts";

function encode(
  rows: Listing[],
  coverage: Coverage[],
  profile: Profile,
  now: number,
) {
  const year = Number(profile.slice(-4));
  const facts: Facts = {
    now,
    health: coverage.flatMap((c) =>
      c.internshipFailure
        ? [true, false]
        : [c.status === "ok" || c.status === "empty"],
    ),
    rows: rows.map((row) => ({
      identity: rows.findIndex(
        (other) => other.id === row.id || other.url === row.url,
      ),
      region: row.region,
      cohort:
        row.cohorts === null
          ? "unknown"
          : row.cohorts.includes(year)
            ? "yes"
            : "no",
      deadline: row.deadline ? Date.parse(row.deadline) : null,
      expiry: row.expiresAt ? Date.parse(row.expiresAt) : null,
      published: Date.parse(row.publishedAt),
      skills: row.skills.length,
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
      policyVersion: z.literal("discovery-v1"),
      status: z.enum(["complete", "partial", "unavailable"]),
      digest: z.string(),
      decisions: z
        .array(
          z.strictObject({
            index: z.int(),
            action: z.enum([
              "confirmed",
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
  signal: AbortSignal,
) {
  const variables = { facts: encode(rows, coverage, profile, now) };
  const response = await fetch("https://cloud.xpectrum.dev/v1/runs", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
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
