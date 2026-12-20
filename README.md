# Radarix · Context War

[Open the live review](https://radarix-context-war.tutankhaman.workers.dev/) · [View the deployed commit ID](https://radarix-context-war.tutankhaman.workers.dev/api/version) · [Read the AI usage log](PROMPTS.md)

**Asha’s CGPA drops from 7.2 to 6.9. Why does her backlog record disappear from the proof?** One verified failure is enough to rule her out. Radarix reads a placement packet, resolves conflicting records and shows which facts the decision depends on.

[Deployed source 9014222](https://github.com/tutankhAman/sprout/tree/90142224187bde91251801c4571784e881ac740f) · [Submission notes and verification](SUBMISSION.md)

## Try it in one minute

1. From **Recent reviews**, open **Official correction**. Mira has a 7.8 transcript. A correction says 7.3. Open **Evidence → Minimal proof** to isolate the two deciding records from the packet of 30.
2. Open T2, choose **Edit record**, change 7.3 to 7.9 and **Run again**. Check how the decision and citations change. Reset to keep the original.
3. On the dashboard, select a date in **Review activity** to open the corresponding cases. The sample history is fictional. Switch to **My workspace** to see only your imports.
4. Open **Evaluation** and run the sample. Each pair changes one fact. The same packets are also checked in reverse order. Inspect any result to trace the decision.

## Bring your own fictional packet

Choose **New review**. Download the [policy PDF](src/context-war/samples/policy.pdf) and [Word transcript](src/context-war/samples/transcript.docx) in the uploader and select them together. Confirm the two records, ask “Does Asha qualify for the Nexa drive?” and select **Evaluate case**. The progress view tracks validation, eligibility, citation checks and saving. Asha qualifies under this one-rule policy.

- JSON accepts one packet or an array. You can paste JSON or enter records manually.
- PDF, DOCX, TXT and Markdown files combine into one case. The filename without its extension supplies the record ID. For multiple records per file, begin each on its own line with a marker such as `[D1]` or `T2:`.
- Files are read in the browser. Review the text before sending. Scans need OCR first. Word extraction covers the main body. Columns, tables, images and headers can lose information. Use unlocked files up to 100 pages per PDF, 15 MiB combined, 3 MiB extracted text and 30 cases per batch.
- Evaluation sends the text packet to the Worker. Up to eight ambiguous records can go to Meta for numeric extraction. The Worker does not persist packets. Saved reviews use browser storage. **Share** puts the complete packet into a link anyone holding it can read. Use fictional data only.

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

- `POST /api/context-war` accepts a nonempty string ID, question and 1–100 documents with unique nonempty string IDs and nonempty text. Real judging packets have 30 records. Responses preserve the case ID and contain 1–5 distinct original evidence IDs. Decisions are `eligible`, `ineligible` or `insufficient_info`.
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
