# Sprout · Opportunity Radar

[Import Sprout Radar in Xpectrum](https://cloud.xpectrum.dev/import/JBw7X1CafH1JIjtneeam6Q) · [Open the protected briefing](https://sprout-radar-probe.tutankhaman.workers.dev/) · [Inspect the workflow map](docs/workflow-map.md)

Five listings arrive for the class of 2027. Only one is ready to recommend. Sprout shows which one, accounts for every other listing and keeps the original decision when a reviewer supplies missing evidence.

**Evaluation** opens by default. The public Xpectrum import and daily Morning run use the fixed synthetic cases.

**[Live discovery](https://sprout-radar-probe.tutankhaman.workers.dev/discover)** is a separate manual search for operators. Choose India or worldwide remote and select **Discover**. Jobicy and Himalayas supply real postings. Open **Source evidence** to inspect graduation years, requirements and application dates from the board description. Xpectrum ranks confirmed matches and lists what you still need to check for other leads. See [sources, limits and private workflow setup](docs/discovery.md).

**[AI profile fit](docs/fit.md)** lets you choose a Jobicy role for an on-demand check through Xpectrum and Meta Muse Ember. Expand **AI evidence** to see the wording behind each match. Profile edits and saved checks are free.

## Run it in Xpectrum

1. Sign in to Xpectrum and import **Sprout Radar** into your workspace. The link gives you a copy of the published callable workflow. The public synthetic feeds require no team credentials. Runs can consume workspace credits.
2. Open **Run**, enter `morning-five` in the `caseId` field and run once. Expand the final output's `result`. Check the [saved five-row output](docs/evidence/morning-five.json).
3. Change only `caseId` to `feed-a-down`. The official feed returns HTTP 503. Check [the partial result](docs/evidence/feed-a-down.json) for the warning and the community listing that survives.

The live schedule runs at **09:00 Asia/Kolkata** every day. It calls the same published decision workflow through an authenticated Worker. Its credential stays private. See the [schedule setup and timer proof](docs/canvas.md). The website requires an operator token. Judges can inspect the outputs below without a token.

## Where the five rows went

The synthetic clock is fixed at 18 December 2026, 09:00 IST. Every source ID has one terminal decision.

| Source | Outcome             | Evidence                                                                                           |
| ------ | ------------------- | -------------------------------------------------------------------------------------------------- |
| A-101  | Shortlisted, 50/100 | Northstar Labs accepts the class of 2027. The internship closes on 22 December.                    |
| B-201  | Merged into A-101   | Both listings identify role NS-17. The official source wins.                                       |
| A-102  | Excluded            | Deadline passed.                                                                                   |
| A-103  | Excluded            | Kite Systems requires the class of 2028.                                                           |
| B-202  | Held                | Graduation year is missing. A correction for 2027 creates a second recommendation in a linked run. |

## Published checks

Each link opens a normalized response from the published API. The [handwritten expectations](tests/oracle.ts) and [release tests](tests/release/evidence.test.ts) check the saved outputs against the local functions. All eight matched on 20 December 2026.

| Input and actual output                                       | Expected result                     | Observed                   |
| ------------------------------------------------------------- | ----------------------------------- | -------------------------- |
| [morning-five](docs/evidence/morning-five.json)               | One recommendation and one question | A-101 and held B-202       |
| [class-2028](docs/evidence/class-2028.json)                   | Change only the audience            | A-103 replaces A-101       |
| [multiple-match](docs/evidence/multiple-match.json)           | Break a score tie consistently      | A-104, A-106, A-105        |
| [missing-eligibility](docs/evidence/missing-eligibility.json) | Withhold an uncertain listing       | B-202 held                 |
| [feed-a-down](docs/evidence/feed-a-down.json)                 | Preserve community results          | Partial, B-201 shortlisted |
| [feed-b-down](docs/evidence/feed-b-down.json)                 | Preserve official results           | Partial, A-101 shortlisted |
| [both-down](docs/evidence/both-down.json)                     | Report an outage                    | Unavailable, two errors    |
| [empty](docs/evidence/empty.json)                             | Distinguish valid empty feeds       | Complete, zero rows        |

## Edit the UI

```sh
bun install --frozen-lockfile
bun run dev
```

Open [Evaluation](http://127.0.0.1:5173/) or [Live discovery](http://127.0.0.1:5173/discover). Edit [Archive.tsx](src/archive/Archive.tsx) or [the discovery page](src/discovery/ui/index.tsx). Vite refreshes React and Tailwind on save.

The dev server forwards `/api/` requests to the protected preview. Starting Vite and editing components require no credentials. Authenticated searches and AI checks use real services and can spend credits.

For a local API, run `bun run build && bun run preview` in one terminal and `bun run dev --mode worker` in a second. This uses Wrangler on port 8787 with local bindings. Protected workflows require their own configuration.

## Reproduce locally

Use Bun 1.4.4 and Node 24. The local checks require no paid keys.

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

Use the [rehearsal guide](docs/demo.md) for live verification, failure recovery and timing. Never put a workflow key into the browser. The [versioned manifest](workflows/manifest.json) pins compiled JavaScript and describes inputs, outputs and failure paths.

## Build journal

| Milestone                                                          | Engineering decision and evidence                                                                           |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| [1 · Platform proof](https://github.com/tutankhAman/sprout/pull/1) | [Verify the form, timer and protected proxy](docs/bootstrap.md) before adding rules.                        |
| [2 · Feeds](https://github.com/tutankhAman/sprout/pull/2)          | [Preserve provenance](docs/feeds.md) through normalization and duplicate resolution.                        |
| [3 · Decisions](https://github.com/tutankhAman/sprout/pull/3)      | [Check deadlines and eligibility before scoring](docs/decisions.md). Keep uncertain records out of ranking. |
| [4 · Archive](https://github.com/tutankhAman/sprout/pull/4)        | [Deduplicate daily calls](docs/canvas.md) and keep immutable, session-scoped review history.                |
| [5 · Briefing](https://github.com/tutankhAman/sprout/pull/5)       | [Stream completed stages](docs/briefing.md). A dropped connection offers a read-only lookup.                |
| 6 · Release                                                        | [Run evidence and reproduction](docs/demo.md) cover all eight public cases.                                 |

## Scope and prior work

The [competition brief](https://klymb.ai/learn/hackathon?event=xpectrum-workflows) describes two snapshots and a student profile. The official evaluation files were unavailable. These examples use synthetic records, sample URLs and provisional scoring. Evaluation uses no real listings or student data. Discovery uses public job boards and preset profiles. The digest uses deterministic wording because the workspace offered no configured model. The synthetic Radar runs used zero model tokens. The separate, optional Fit workflow uses Meta model tokens. The local rubric is a development check, not an official score.

[BRB](https://github.com/parazeeknova/brb) informed the adapter and URL normalization design. No BRB code, ranking logic or prebuilt workflow was imported. We built the fixtures, workflow functions, interface and tests for Sprout with Codex and Pstack. The project uses Xpectrum, Cloudflare Workers and D1, Bun, TypeScript, React, Tailwind, Vite, Drizzle, Zod, Biome, Vitest, Miniflare, Playwright, axe and GitHub Actions. See [package versions](package.json) and the [lockfile](bun.lock).
