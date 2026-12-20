# Synthetic feed rehearsal

The local runner exercises two HTTP sources and the same TypeScript functions compiled for Xpectrum. The Worker only serves raw fixtures. No evaluation data, live ranking, or publication is involved. Radarix Radar was tested in the Xpectrum editor against the deployed Worker. The credential-free workflow is now published. The earlier scheduled and callable probes remain separate.

## Reproduce

Use the pinned Bun version. Run `bun install --frozen-lockfile`, `bun run build` and `bun run preview`. In another terminal run each case below. The runner requests only the local Worker on port 8787.

```sh
bun scripts/rehearse.ts morning-five
bun scripts/rehearse.ts feed-a-down
bun scripts/rehearse.ts feed-b-down
bun scripts/rehearse.ts both-down
bun scripts/rehearse.ts empty
```

| Local check  | A         | B         | Received | Distinct | Status      |
| ------------ | --------- | --------- | -------: | -------: | ----------- |
| morning-five | 3         | 2         |        5 |        4 | complete    |
| feed-a-down  | 503 twice | 2         |        2 |        2 | partial     |
| feed-b-down  | 3         | 503 twice |        3 |        3 | partial     |
| both-down    | 503 twice | 503 twice |        0 |        0 | unavailable |
| empty        | 0         | 0         |        0 |        0 | complete    |

Inspect `sources`, `feedErrors`, `records` and `merged`. A-101 and B-201 share Northstar Labs posting NS-17. Synthetic precedence selects A-101 as the organizer listing. The selected link keeps its tracking parameter for evidence. The comparison URL omits it. B-202 has no known graduation year and needs review. A source failure creates no decisions for unseen rows.

## Xpectrum editor verification

These are live synthetic runs from 20 December 2026 IST. Worker version `c740dcc1-6fcb-4b76-b291-3b2a448a2e3a` served the deployed snapshots. Each five-second limit applies to connection, read and write individually.

| Scenario         | Steps |     Time | Result                                                       |
| ---------------- | ----: | -------: | ------------------------------------------------------------ |
| morning-five     |     9 |   848 ms | Five rows, four distinct, B-201 merged into A-101 by role ID |
| feed-a-down      |     9 | 1,566 ms | Partial, B-201 and B-202 survive                             |
| feed-b-down      |     9 | 1,596 ms | Partial, A-101, A-102 and A-103 survive                      |
| both-down        |     7 | 1,863 ms | Unavailable, two source errors, no records emitted           |
| empty            |     9 | 1,017 ms | Complete, zero rows and no errors                            |
| Reversed batches |     9 |   896 ms | Identical result JSON with B-201 first in Normalize          |
| Restored bundles |     9 | 1,000 ms | Identical result JSON after reload                           |

To reproduce the canvas, use the [manifest](../workflows/manifest.json) and run `bun run build:nodes` followed by `bun run test:nodes`. The callable probe and morning schedule remain unchanged.

1. Start with required short text caseId. Bind case maps approved synthetic scenarios to urlA and urlB. Unknown cases stop before any request.
2. Connect the two [API Requests](https://docs.xpectrum.dev/nodes/tools) in sequence. Each GET uses its own validated URL. Set [retry and fallback](https://docs.xpectrum.dev/agentic-flow/error-handling) to one retry after 500 ms and fixed outputs of status_code 0, body `sprout-request-exhausted` and empty headers. This lets B run even if A fails.
3. Map status_code and body from each request into statusA, bodyA, statusB and bodyB. Check feeds recognizes the fallback marker. The Any source switch sends status equal to unavailable directly to No sources. Otherwise Normalize receives batches and Merge receives rows. Feed results returns status, sources, feedErrors, inputCount, distinctCount, merged and records.
4. For the reversal check, the test wrapper passed a reversed copy of batches into Normalize. Restore the original bundle afterward. All four saved JavaScript functions matched their compiled text after reload. The organizer link retained its tracking parameter and the B-202 eligibility issue remained visible.

**Platform limits.** Xpectrum labeled handled outages “Completed with exceptions”. The native failure path exposed HttpRequestNodeError without a usable HTTP status for the 503. The draft therefore reports a transport error and the configured exhausted retry count. The native retry setting can retry permanent failures too. The local runner sees the actual HTTP status and retries only timeouts, 408, 429 and 5xx. Neither path returns raw error text. A successful empty snapshot stays distinct from an outage.

## Evidence and limits

The merged probe at 9152279 has no normalization benchmark. The first local sample on this branch measured 2.42 ms p95 for 30 warmed iterations of 1,000 rows excluding HTTP. CI runs `bun run benchmark:feeds` and rejects a p95 above 150 ms or a wrong record count.

Run `bun run test:rubric` for individual synthetic case results. Independent expectations cover all five source rows, the shared NS-17 identity, each individual outage, a total outage and two empty snapshots. All ten cases passed locally. Deadline exclusion, profile eligibility, uncertainty routing and ranking remain untested here. The official evaluation pack is unavailable. These results provide no official score.
