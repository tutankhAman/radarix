# Synthetic decision rehearsal

The published Radar workflow uses a fixed clock and a temporary policy. The official evaluation pack was unavailable for this run. The same synthetic fixtures drive local tests and the published graph. The hosted probe still checks source IDs.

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

## Published Xpectrum workflow

The [manifest](../workflows/manifest.json) records the current routes. Use the same output bundle for Assemble and Empty digest. Outage digest supplies empty collections and exits before scoring. All three branches return a single result object.

The workspace model selector was empty. The published workflow uses template wording. The [optional prompt](../workflows/prompts/digest.md) receives only the match count. Its local tests simulate invalid output, timeout and failure. No model tokens were used. A live model test remains open.

## Review identity

Missing and repeated IDs get an ordinal derived from sorted source evidence. Reordering the same snapshot preserves those keys. A different snapshot can change them. Bind each review to the originating run and its evidence before applying a correction.

## Local timing

On 30 warmed iterations of 1,000 rows, feed processing measured 4.10 ms p95 and the full rule path measured 7.28 ms p95. These are separate samples excluding HTTP and model latency. Phase B had no full-rule benchmark. Reproduce with `bun run benchmark:feeds`. The limits are 150 ms and 300 ms respectively.

## Published graph evidence

On 20 December 2026 IST, Xpectrum confirmed that the live Radarix Radar version matched the draft. After publishing the fix for reordered malformed rows and reloading, we ran each case from the editor against Worker version `22fa52cd-792b-4cd7-8245-15a69677a9d2`. We compared the entire result object to local JSON with the expected native transport marker for unavailable feeds. All eight matched, including digest text. The durations are Xpectrum's reported run times.

| Case                                        | Seconds | Result                                                 |
| ------------------------------------------- | ------- | ------------------------------------------------------ |
| morning-five                                | 2.631   | A-101 shortlisted, B-202 held, five rows accounted for |
| multiple-match (original three-row version) | 2.391   | A-104, A-106, A-105 in that order                      |
| missing-eligibility                         | 2.397   | B-202 held and no matches                              |
| class-2028                                  | 2.527   | A-103 shortlisted, B-202 held                          |
| empty                                       | 2.019   | Complete with zero matches                             |
| feed-a-down                                 | 2.977   | Partial with B-201 shortlisted and B-202 held          |
| feed-b-down                                 | 2.680   | Partial with A-101 shortlisted                         |
| both-down                                   | 2.115   | Unavailable with two errors and no digest              |

For the last three cases Xpectrum reported “Completed with exceptions” and returned the structured result. Check the output and the status together. A downstream consumer must retain the warning and distinguish a total outage from a valid empty digest.

Ten hosted desktop and mobile checks passed. The hosted health and denial tests hit the real Worker. The browser stream cases use simulated responses. On 20 December 2026, authenticated calls to the published Radar API matched the local decision results for all eight cases above. Five succeeded and three reported partial-succeeded for the simulated feed failures. All used zero model tokens.
