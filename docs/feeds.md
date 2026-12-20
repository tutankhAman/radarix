# Synthetic feed rehearsal

The local runner exercises two HTTP sources and the same TypeScript functions compiled for Xpectrum. The Worker only serves raw fixtures. No evaluation data, live ranking, or publication is involved. The feed workflow is unverified on Xpectrum. The earlier scheduled and callable probes remain separate.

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

## Canvas setup awaiting live verification

1. Run `bun run build:nodes` and `bun run test:nodes`. Use the named bundles and output fields in [the manifest](../workflows/manifest.json). Bind caseId from the form to context. Use only urlA and urlB from that function. Never accept a caller URL.
2. Configure each [API Request](https://docs.xpectrum.dev/nodes/tools) with five-second timeouts, automatic retry off and a [failure path](https://docs.xpectrum.dev/agentic-flow/error-handling). Pass initial HTTP status and error type to retry. Route 1 to one additional GET for that source. Route 0 directly onward. Both paths must allow the other source to run. Confirm how the live failure path exposes HTTP status before relying on selective retries. Never pass raw error messages into the public result.
3. Bind each final status, body string, error type and retry count to health using the A and B suffixes. Switch on status. Unavailable ends with both errors. Otherwise pass batches to normalize and rows to merge. Return counts, records, merged links, source status and errors.
4. Inspect a real five-row run, reverse the order of batches and compare the chosen link. Force B offline and verify the two attempts, three healthy rows and one safe error. Verify URL support in the function sandbox. Local parity tests provide the standard URL constructor.

## Evidence and limits

The merged probe at 9152279 has no normalization benchmark. The first local sample on this branch measured 2.42 ms p95 for 30 warmed iterations of 1,000 rows excluding HTTP. CI runs `bun run benchmark:feeds` and rejects a p95 above 150 ms or a wrong record count.

Run `bun run test:rubric` for individual synthetic case results. Independent expectations cover all five source rows, the shared NS-17 identity, each individual outage, a total outage and two empty snapshots. All ten cases passed locally. Deadline exclusion, profile eligibility, uncertainty routing and ranking remain untested here. The official evaluation pack is unavailable. These results provide no official score.
