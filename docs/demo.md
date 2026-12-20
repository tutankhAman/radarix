# Judge rehearsal and release evidence

[Import Radar](https://cloud.xpectrum.dev/import/JBw7X1CafH1JIjtneeam6Q) · [Public journal](../README.md) · [Workflow map](workflow-map.md)

The published copy requires an Xpectrum workspace. Its feeds point to public synthetic snapshots. The [hosted judging view](https://sprout-radar-probe.tutankhaman.workers.dev/judge) opens without sign-in and uses only synthetic feeds. Use fictional evidence for review. No organizer data or Xpectrum credential is required to read the linked JSON.

## Runs to inspect

1. Run `morning-five` and expand the final `result`. Look for five records, four distinct listings and one shortlisted role. Open the [standard result](evidence/morning-five.json). Find the two NS-17 source IDs and B-202's missing graduation year.
2. Run `feed-a-down`. The simulated HTTP 503 persists after one retry. Open the [partial result](evidence/feed-a-down.json). Verify the warning names feed A, B-201 survives and B-202 stays held. Xpectrum may show completion with exceptions.
3. For a profile comparison, run `class-2028`. The same clock and source data now favor Kite Systems. In the hosted judging view, use Run comparison. Alternatively use Review to record synthetic organizer confirmation for B-202, then reopen the original.

4. Run `multiple-match` for the [48-row campus result](evidence/multiple-match.json). Search for Marigold to find the tenth ranked role. Clearing the filter restores all 32 results without another execution.

## Seven checks

The [Problem 2 brief](https://www.klymb.ai/hackathons/xpectrum-workflows#problems) gives the five-row example. The organizers’ evaluation files were unavailable. These fictional examples use the fixed 2027 profile and [provisional scoring policy](../workflows/nodes/policy.ts). The scheduled Morning workflow keeps the five-row case.

| Check         | How to reproduce it                                                                                                                                                          |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source fields | In `multiple-match`, compare A-107 and B-217 with the two [source shapes](../fixtures/multiple-match.ts). Check the record IDs, normalized fields, source URLs and evidence. |
| Duplicates    | Six community listings B-217 through B-222 point to A-107 through A-112. The official records retain both sources.                                                           |
| Expiration    | B-211 closes exactly at the reference time and stays eligible. B-214 closed a second earlier. A-129 and B-215 also expired.                                                  |
| Eligibility   | A-130, A-131 and B-216 exclude the class of 2027. In the smaller example, compare `class-2028` with `morning-five`.                                                          |
| Uncertainty   | A-127 and B-213 lack a graduation year. A-128 gives an ambiguous study stage. B-212 lacks a closing date. All four have questions and no score.                              |
| Ranking       | A-107, A-119 and B-203 each earn 100. The tie breaks by source ID. Inspect the scoring contributions and the plain-language digest.                                          |
| Availability  | Run `feed-a-down`, `feed-b-down` and `both-down`. Compare their errors with `empty`, which has two healthy feeds.                                                            |

The [published campus run](evidence/multiple-match.json) matched the independently specified [expected ranks and omissions](../tests/oracle.ts). The remaining nine scenarios, including both review outcomes, retain their [pre-expansion baseline](../tests/nodes/evaluation-lock.test.ts).

## Verification record

The decision and UI baseline is [f151d5f](https://github.com/tutankhAman/sprout/commit/f151d5fdbce0c80557128f041c6539a790dabf08). The original Worker deployment was `9eb0a0f8-e4b2-4b43-a27f-a71e1a05c117`. The release rehearsal used the same decision sources and [compiled bundle hashes](../workflows/manifest.json). The workflow input was a case ID only. All eight cases matched the validated local result after normalizing the unavailable feed error to the published transport fallback. The [published outputs](evidence/) include the upstream run ID in place of the raw result's null placeholder. They exclude headers, workflow secrets and internal trace events.

On 20 December 2026 the five standard API calls had median end-to-end latency 2,692 ms and maximum 3,998 ms. Each used zero model tokens. Time includes HTTP and response decoding. See [browser measurements](briefing.md) and [archive measurements](canvas.md#archive-timing) for the other paths.

| Run                                    | Wall time in ms | Xpectrum time in ms |
| -------------------------------------- | --------------: | ------------------: |
| `4a79a04d-c12e-48b1-aaad-2e3d0826feb8` |            3998 |                2669 |
| `f5f33365-f396-4e8b-9dff-e78a8e3628bb` |            3167 |                2661 |
| `5b939290-b725-4c00-9a6f-175a9d317824` |            2525 |                2059 |
| `87e9b252-8d3f-4f7a-b269-7fb16b1b6c30` |            2692 |                2161 |
| `21d44708-80dc-47d0-ae86-c0c5a8e421fa` |            2623 |                2170 |

## Repeat the verification

Run the [local checks](../README.md#reproduce-locally) first. Run `bunx playwright test -c playwright.preview.config.ts` against a matching deployed build. The suite checks deployed assets and the health endpoint and uses controlled workflow responses for interaction tests. The live desktop and mobile walkthroughs separately exercised the live Worker. A real stream cancelled after its start returned 404 on a read-only lookup six seconds later. The client never launches another workflow automatically.

On a trusted machine only, set the dedicated Radar workflow secret as `RADAR_API_KEY` in an ignored environment file. Run `bun scripts/verify-release.ts --live` only with permission to spend credits. It sends twelve calls and writes new outputs to `artifacts/evaluation`. Inspect differences before updating tracked evidence. The rehearsal fails on a schema or parity mismatch, a repeated ID, a nonzero model token count, median above 12 seconds or a call above 25 seconds.

## Recovery

Keep the deployed Worker and matching published graph together. The previous archive deployment is `ff838589-7801-44df-8a99-c4f0ab50f502` at `/archive`. Preserve D1 data. Recheck the standard and single-outage cases after restoring. See [schedule suspension and restoration](canvas.md#morning-archive-verification-on-20-december-2026). Never publish the callback header or authoring credentials.
