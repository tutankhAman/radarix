# Radarix · Context War

[Open the live review](https://radarix-context-war.tutankhaman.workers.dev/) · [View the deployed commit ID](https://radarix-context-war.tutankhaman.workers.dev/api/version) · [Read the AI usage log](PROMPTS.md)

**Asha’s CGPA drops from 7.2 to 6.9. Why does her backlog record disappear from the proof?** One verified failure is enough to rule her out. Radarix reads a placement packet, resolves conflicting records and shows which facts the decision depends on.

[Deployed commit 807a52e](https://github.com/tutankhAman/sprout/tree/807a52efac7c9b28e217fa9dd714bbc6ea127261) · [Submission notes and verification](SUBMISSION.md)

## Try it in one minute

1. Open **Draft vs. final policy**. Select D3 to inspect Asha’s transcript. D1, D3 and D5 prove eligibility. The draft and the senior’s message are excluded.
2. Open **Test evidence**. Each row removes one citation and reruns the full remaining packet. Another document can sometimes prove the same thing.
3. Select **Change one fact → Lower CGPA to 6.9 → Run again**. Compare the two verdicts. Reset, then remove D5 instead. Without evidence of the backlog count the decision becomes insufficient information.
4. Try **Official correction** for a case with 30 records. Search for T1 in **All records** to see why it lost authority. **Conflicting grades** shows what happens when neither transcript wins.
5. Use **Paste JSON** with any fictional case, then open **API** to copy the request and response. No account or API key required.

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

**Limits.** This is a deterministic English-language agent. AI assisted development and testing. Inference runs inside the Worker without model calls, storage of submitted packets or Xpectrum credentials. Use fictional data only. Unusual wording, ambiguous names, multiple competing final policies, unfamiliar criteria and nested exceptions can be misread. If a complete eligible proof cannot fit five IDs, the review flags insufficient information. The challenge assumes a relevant policy or draft exists. With neither, the fallback cites one available record and asks for review.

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

On 20 December 2026, 109 local checks and 12 live browser tests passed. The live API earned full credit on [30 team-labeled cases](tests/context-war/holdout.ts) and 30 shuffled variants padded to 30 records. [Scoring](tests/context-war/score.ts) uses the best accepted evidence set and counts verdict points independently. The [runner](scripts/context-war.ts) sends five requests at a time. The two variants of each case share a label. These results measure our fixtures only. The organizers’ hidden tests remain unknown.

## Pre-built disclosure

This branch builds on Radarix Opportunity Radar at [aad2a5f](https://github.com/tutankhAman/sprout/tree/aad2a5fe1e98fda8a794311a37e013e839ee16cc). We reused the repository, radar mark, mist artwork, DM Sans, design conventions, React/Vite setup, Cloudflare tooling and testing infrastructure. The Context War packet parser, proof engine, audit and replay interface, Worker endpoint, evaluation fixtures and tests were built for this entry. The [previous product](OPPORTUNITY-RADAR.md) and its Xpectrum workflow remain separate. Use the `cw:` commands for this submission.
