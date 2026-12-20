# Radarix · Context War

[Open the live review](https://radarix-context-war.tutankhaman.workers.dev/) · [View the deployed commit ID](https://radarix-context-war.tutankhaman.workers.dev/api/version) · [Read the AI usage log](PROMPTS.md)

**Asha’s CGPA drops from 7.2 to 6.9. Why does her backlog record disappear from the proof?** One verified failure is enough to rule her out. Radarix reads a placement packet, resolves conflicting records and shows which facts the decision depends on.

[Deployed source cc048a8](https://github.com/tutankhAman/sprout/tree/cc048a89a7e5b03c912e365614cdc33cff57ed9a) · [Submission notes and verification](SUBMISSION.md)

## Try it in one minute

1. From **Recent reviews**, open **Official correction**. Mira has a 7.8 transcript. A correction says 7.3. Open **Evidence → Minimal proof** to isolate the two deciding records from the packet of 30.
2. Open T2, choose **Edit record**, change 7.3 to 7.9 and **Run again**. Check how the decision and citations change. Reset to keep the original.
3. On the dashboard, select a date in **Review activity** to open the corresponding cases. The sample history is fictional. Switch to **My workspace** to see only your imports.
4. Open **Evaluation** and run the sample. Each pair changes one fact. The same packets are also checked in reverse order. Inspect any result to trace the decision.

## Bring your own fictional packet

Choose **New review** and select a sample. Each opens the [Meridian policy PDF](src/context-war/samples/commercial/meridian-policy.pdf) and one Word register for a total of 30 records. Press Tab or select Accept below the gray question, type your own, or select **Evaluate case** to use the suggestion directly. The AI label appears when Meta supplies the question.

| Sample register                                                         | Decision                 | Deciding evidence                                                                                         |
| ----------------------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------- |
| [Nila Menon](src/context-war/samples/commercial/meridian-register.docx) | Eligible                 | The official correction raises 7.48 to 7.51, clearing 7.50. See P3, R4, R5 and R6.                        |
| [Kabir Das](src/context-war/samples/commercial/meridian-kabir.docx)     | Ineligible               | The correction lowers 7.54 to 7.49, below 7.50. See P3 and R4.                                            |
| [Leela Sen](src/context-war/samples/commercial/meridian-leela.docx)     | Insufficient information | Equally authoritative grades of 7.63 and 7.46 fall on opposite sides of the threshold. See P3, R3 and R4. |

Open **Evidence → Minimal proof** and remove R4 to see the decision change.

**Try 8 cases** opens the [Meridian batch](src/context-war/samples/commercial/meridian-batch.json) with 240 records. The results isolate this upload and prioritize unresolved cases. Add a missing record or correction from the verdict. Uploading further evidence creates a separate review. Simulated changes stay in the current session.

- Upload files up to 100 MiB each. The interface has no fixed batch or record count. Device memory, expanded document size and storage capacity still matter.
- PDF, DOCX, PNG, JPG, WebP, TXT and Markdown files combine into one case. A filename supplies the default record ID. Mark multiple records with `[D1]` or `T2:` at the start of each line. Word extraction reads main-body text. Unlock protected files first.
- Paste or upload JSON as one packet, multiple packets or an array of records. Supplied IDs and questions are preserved. If metadata is missing, review the proposed values before evaluation.
- Use fictional data. Saved reviews use browser storage. **Share** puts the packet in a link anyone holding it can read. The Worker does not persist packets. Check names, grades and dates in the editable preview because extraction can make mistakes.

## Where AI is used

1. The browser extracts digital text. [Muse Ember 1.1](src/context-war/vision.ts) transcribes uploaded images and PDF pages without usable text via `POST /api/read-image`. No separate OCR service is required.
2. For a missing question, the browser can send excerpts of up to 60 records to `POST /api/suggest-question`. [Question generation](src/context-war/question.ts) sends selected records to Meta and verifies the names. Clear local suggestions remain available during a delay or outage. Ambiguous names require a choice.
3. The judge already supplies the question and text. Only the [semantic pass](src/context-war/semantic.ts) can call Meta during judging. It reads selected ambiguous measurements from up to eight records. [Proof selection](src/context-war/proof/index.ts) applies authority and precedence rules and selects citations. The review and export identify successful model contributions.

Large browser reviews above 512 KiB of serialized JSON or 100 records use a local [background worker](src/context-war/ui/large-review.ts) with the same decision rules and no remote measurement pass. This does not change the public judge contract.

## Judge API

Use the public endpoint directly. This example reproduces the organizer’s short packet.

```sh
curl -sS https://radarix-context-war.tutankhaman.workers.dev/api/context-war \
  -H 'Content-Type: application/json' \
  --data-binary @- <<'JSON'
{
  "case_id": "CW-001",
  "question": "Does Asha qualify for the Nexa drive?",
  "documents": [
    {"id":"D1","text":"Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs."},
    {"id":"D2","text":"Nexa drive policy (draft): CGPA of at least 7.5."},
    {"id":"D3","text":"Official transcript, Asha: CGPA 7.2."},
    {"id":"D4","text":"Message from a senior: Nexa now needs a CGPA of 8.0."},
    {"id":"D5","text":"Exam cell record, Asha: no active backlogs."}
  ]
}
JSON
```

```json
{ "case_id": "CW-001", "decision": "eligible", "evidence": ["D1", "D3", "D5"] }
```

- `POST /api/context-war` accepts a nonempty string ID, question and one or more documents with unique nonempty string IDs and nonempty text. Real judging packets have 30 records. Responses preserve the case ID and contain 1–5 distinct original evidence IDs. Decisions are `eligible`, `ineligible` or `insufficient_info`.
- Add `?explain=1` for the same decision with requirement checks, source excerpts, exclusion reasons and removal trials. `GET /api/examples` serves the three sample packets.
- Invalid JSON, fields or duplicate IDs return HTTP 400. The body limit is 512 KiB. Oversized requests return 413. An invalid internal citation set returns 422. Errors contain an `error` message.

## How the proof works

[Extraction](src/context-war/extract/index.ts) scopes records to the student and drive. The [proof engine](src/context-war/proof/index.ts) applies corrections by field and amendments by clause. A draft alone cannot decide the case. Equal-authority values matter only if they straddle the cutoff.

For a rejection, Radarix picks one proven disqualifier. For a gap it cites the relevant policy and any explicit pending notice. For a conflict it includes both sources. To prove eligibility it searches combinations of records within the five-ID budget, so a single joint transcript can replace several individual records. The [Worker](src/context-war/worker.ts) checks the final IDs and serves both the judge and the interface.

**Meta and fallback.** The [semantic pass](src/context-war/semantic.ts) uses Meta muse-ember-1.1 for selected ambiguous measurements when the Worker has a `MODEL_API_KEY` secret. It requires matching IDs, literal excerpts, supported fields and bounded values. The rules engine decides and selects evidence. Without credentials or after provider failure, local rules run and detected unresolved thresholds are marked as gaps. Model requests can incur charges.

**Limits.** This prototype handles English-language placement records. Unusual wording, ambiguous names, multiple competing final policies, unfamiliar criteria and nested exceptions can be misread. If a complete eligible proof cannot fit five IDs, the review flags insufficient information. The challenge assumes a relevant policy or draft exists. With neither, the fallback cites one available record and asks for review.

## Reproduce the checks

Use Bun 1.4.4 and a current Node installation.

```sh
git clone --branch radarix/context-war --single-branch https://github.com/tutankhAman/sprout.git
cd sprout
bun install --frozen-lockfile
bunx playwright install chromium webkit
bun run cw:check
bun run cw:preview
```

The local review runs at `http://127.0.0.1:8795`. Stop preview before running the full check again. To grade the live deployment, run `CW_URL=https://radarix-context-war.tutankhaman.workers.dev bun run cw:score`. Substitute `cw:e2e` to run the browser suite against that URL.

For hot reload, keep preview running and launch `bun run cw:dev` in a second terminal. The dev server proxies the API to port 8795. The optional provider credential belongs only in the Worker environment.

- `bun run cw:score` scores 30 labeled cases and 30 padded, shuffled variants.
- `bun run cw:benchmark` checks 1,000 generated cases, including 500 pairs and order reversals.
- `bun run cw:unseen` replays 24 separately written cases. See [the first run and retest](SUBMISSION.md). All suites are internal. The organizers’ hidden results are unknown.

## Pre-built disclosure

This branch builds on Radarix Opportunity Radar at [aad2a5f](https://github.com/tutankhAman/sprout/tree/aad2a5fe1e98fda8a794311a37e013e839ee16cc). We reused the repository, radar mark, mist artwork, DM Sans, the later Radarix dashboard, activity chart and Scan progress layout, React/Vite setup, Cloudflare tooling and testing infrastructure. The Context War packet parser, proof engine, audit and replay interface, Worker endpoint, evaluation fixtures and tests were built for this entry. The [previous product](OPPORTUNITY-RADAR.md) and its Xpectrum workflow remain separate. Use the `cw:` commands for this submission.
