# Sprout · Opportunity Radar

[Decision rehearsal](docs/decisions.md) · [Synthetic expectations](tests/oracle.ts)

[Feed PR](https://github.com/tutankhAman/sprout/pull/2) · [Live feed evidence](docs/feeds.md) · [Verified probe PR](https://github.com/tutankhAman/sprout/pull/1)

[Workflow probe](https://sprout-radar-probe.tutankhaman.workers.dev) · [Probe design](docs/probe.md) · [Canvas verification](docs/canvas.md)

This development build checks whether a workflow can return five synthetic source IDs intact. The preview serves the check page publicly. The run endpoint is connected to the published Xpectrum form and requires a separate operator token. Never enter an Xpectrum key into the web page.

## Reproduce the checks

Use Bun 1.4.4 and Node 24. Run the following from the repository root.

```sh
bun install --frozen-lockfile
bun run lint
bun run typecheck
bun run test:unit
bun run test:rubric
bun run benchmark:feeds
bun run build:nodes
bun run test:nodes
bun run test:integration
bun run build
bunx playwright install chromium webkit
bun run test:e2e
```

Run `bun run preview` to open a local Worker on port 8787. The optional live bindings are `XPECTRUM_API_KEY` and a separate random `PROBE_TOKEN` of at least 32 characters. Use ignored .dev.vars locally and Worker secrets for hosted checks. A single operator can start at most six requests per minute per rate limiter location. Each manual retry may consume credits.

Use `bunx playwright test -c playwright.preview.config.ts` to repeat the browser checks against the preview. The suite checks real health and denial responses. Playwright supplies all successful and interrupted workflow events for these tests. No live key is needed.

## Build journal

The default branch had no build baseline. At c8ace57, a fresh install produced 93,377 bytes of gzipped browser JavaScript against a 163,840-byte limit. The [first CI run](https://github.com/tutankhAman/sprout/actions/runs/50519531243) passed all six suites and the aggregate gate. Changing A-101 to A-999 on a disposable local branch failed one of 16 unit cases. Restoring the fixture passed all 16. The deployed Worker version 2ef096bd-17ff-4e50-b6b7-a5dafd0ee431 returned HTTP 200 for health and HTTP 503 with no workflow key. Chromium desktop and WebKit mobile passed all ten browser checks against that deployment.

The [competition brief](https://klymb.ai/learn/hackathon?event=xpectrum-workflows) names two snapshots, a profile, reference time and scoring rules. No evaluation files were available to hash. The synthetic case cannot establish official scoring coverage. No BRB code or pre-built workflows were imported. Package versions are recorded in bun.lock.

### Gate rehearsal and preview update

GitHub Actions ran the same jobs on a disposable branch with a push trigger. Replacing A-101 with A-999 [failed the aggregate gate](https://github.com/tutankhAman/sprout/actions/runs/50520769296). Reverting that one change [passed all jobs](https://github.com/tutankhAman/sprout/actions/runs/50520933649). The rehearsal branch was removed.

Revision 06fd740 deployed as Worker version e2851a67-9ceb-4007-975b-37c79bc45d5c. The initial deployment check caught two HTTP 404s for the JavaScript asset. Three later downloads matched the build and all ten browser checks passed on rerun. The preview suite now compares the hosted HTML, CSS and JavaScript to the local production build before starting. Run it from the deployed revision.

### Trusted timing check

Only after publishing the form and setting both Worker secrets, put the separate operator token under `PROBE_TOKEN` in the ignored file `private/preview.json`. Run `bun scripts/verify-preview.ts` from a trusted machine. This sends three requests that can consume credits. The script requires two distinct, successful runs within 20 seconds each, with valid source IDs and reported service timing. It prints the run ID, service time and end-to-end time in milliseconds for valid results. Before configuration, three 503s correctly failed verification. With the published form connected, the latest trial returned three successful runs. See [live timing and the HTTP failure test](docs/canvas.md).

### Scheduled result

The 09:06 IST test on 20 December returned the same five IDs as the live form in 405 ms of execution. The trigger fired 17 seconds after its target. Two nested workflow attempts failed on schedule, so both canvases now use the same compiled logic directly. See the [run evidence and restored schedule](docs/canvas.md#scheduler-failure-and-recovery). Verification applies only to the synthetic probe.
