# Synthetic decision rehearsal

The Xpectrum draft uses a fixed clock and a temporary policy. The official evaluation pack was unavailable for this run. All results below come from local synthetic fixtures. The hosted probe still checks source IDs.

## Trace a case

Run `bun run test:rubric` to generate one JSON file per case under `artifacts/evaluation/`. Open `morning-five.json` and follow each ID from `records` into the shortlist or omissions. Compare with the [handwritten expectations](../tests/oracle.ts). Run `bun run build:nodes && bun run test:nodes` to exercise the compiled functions with reversed feed order.

| Source | Decision          | Evidence                            |
| ------ | ----------------- | ----------------------------------- |
| A-101  | Shortlisted at 50 | Open internship for the 2027 cohort |
| B-201  | Merged into A-101 | Same NS-17 role                     |
| A-102  | Excluded          | Deadline passed                     |
| A-103  | Excluded          | Graduation year mismatch            |
| B-202  | Held for review   | Missing eligibility evidence        |

Switch to `class-2028` and A-103 becomes the sole match. In `multiple-match`, A-104 and A-106 both earn 83.33 and sort by source ID ahead of A-105 at 66.67. In `missing-eligibility`, B-202 remains in review and the shortlist stays empty.

## Rules under test

- Compare deadlines with 18 December 2026 at 09:00 IST. Equality stays open. A date without a time or offset, an impossible date or an unresolved date conflict needs review.
- Require explicit graduation-year evidence. Score only confirmed matches. An internship earns 50 points. Divide another 50 evenly among TypeScript, SQL and Python, count distinct explicitly listed matches and round the combined skill points to hundredths. Resolve score ties by source ID and then by the feed-qualified key.
- Bind Normalize.rows directly to Assemble and Empty digest. Rebuild groups from those rows and compare decisions, mirror reasons, rank, source coverage and counts. This catches changes between normalization and assembly, including a substituted URL with recalculated scores. It cannot establish whether the original feed was truthful.
- With one source down, label the digest partial and keep the working source. Xpectrum's retry fallback supplies a transport marker. The local HTTP harness can also see the underlying HTTP error. With both down, return two errors and a null digest. Two valid empty feeds instead produce a complete result with zero matches.

## Xpectrum draft

The [manifest](../workflows/manifest.json) records the current routes. Use the same output bundle for Assemble and Empty digest. Outage digest supplies empty collections and exits before scoring. All three branches return a single result object.

The workspace model selector was empty. The draft uses template wording. The [optional prompt](../workflows/prompts/digest.md) receives only the match count. Its local tests simulate invalid output, timeout and failure. No provider cost or published decision latency has been measured. Keep the verification flag false until callable runs match the fixtures.

## Local timing

On 30 warmed iterations of 1,000 rows, feed processing measured 4.12 ms p95 and the full rule path measured 7.31 ms p95. These are separate samples excluding HTTP and model latency. Phase B had no full-rule benchmark. Reproduce with `bun run benchmark:feeds`. The limits are 150 ms and 300 ms respectively.
