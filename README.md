# Sprout · Opportunity Radar

[Workflow probe](https://sprout-radar-probe.tutankhaman.workers.dev) · [Probe design](docs/probe.md) · [Canvas verification](docs/canvas.md)

This development build checks whether a workflow can return five synthetic source IDs intact. The preview serves the check page publicly. The run endpoint requires a separate access token and stays unavailable until a published workflow key is configured. Never enter an Xpectrum key into the web page.

## Reproduce the checks

Use Bun 1.4.4 and Node 24. Run the following from the repository root.

```sh
bun install --frozen-lockfile
bun run lint
bun run typecheck
bun run test:unit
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
