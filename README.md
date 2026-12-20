![radarix dashboard with sample placement reviews and cases that need attention](docs/dashboard.png)

# radarix · context war

Built for the [Klymb.ai](https://klymb.ai) Vibe Code Hackathon.

[check deployed version](https://radarix-context-war.tutankhaman.workers.dev/api/version) · [ai usage log](PROMPTS.md)

does a student qualify for a campus placement drive? radarix reads all 30 records and returns a decision with the smallest set of supporting records it can find, up to five.

## try one change

open **asha · nexa** under **recent reviews**. nexa requires a cgpa of at least 7.0 and zero active backlogs. open **evidence → minimal proof**, edit the transcript from 7.2 to 6.9 and select **run again**.

| cgpa | decision     | what proves it                                                               |
| ---- | ------------ | ---------------------------------------------------------------------------- |
| 7.2  | `eligible`   | the final policy, transcript and exam cell record prove both requirements    |
| 6.9  | `ineligible` | the policy and transcript prove one failure, so the backlog record drops out |

the draft sets a higher cutoff of 7.5. a senior claims it rose to 8.0. neither overrides the final policy.

## from 240 records to one correction

choose **new review → try 8 cases**. radarix checks 240 records across eight applications and puts unresolved cases first. open any result to trace a requirement back to the exact text that settled it.

for a closer look, choose **new review → nila menon**. radarix reads a policy pdf and a word register. the cutoff is 7.50. her transcript says 7.48, but an official correction raises it to 7.51.

![nila menon qualifies for meridian analytics. four cited records establish her corrected cgpa, backlog status and graduation year.](docs/nila-review.png)

- **evidence** connects the correction to the original grade and narrows 30 records to four citations.
- **test evidence** removes each citation in turn and reruns the case. without the correction, the original grade applies and nila falls below the cutoff.
- **scenario lab** lets you change a fact and compare both verdicts and their citations. the saved review stays intact.

the dashboard accepts files up to 100 mib each, including scans and photos. when a case exceeds 100 records or 512 kib of json, a background worker runs the same rules in the browser without remote grade extraction. available memory and storage limit the size of a review.

## public api

send one json packet per request to `/api/context-war` using post. no sign-in is required. this shortened example uses five records.

```sh
curl https://radarix-context-war.tutankhaman.workers.dev/api/context-war --json @- <<'json'
{
  "case_id": "cw-001",
  "question": "does asha qualify for the nexa drive?",
  "documents": [
    {"id": "d1", "text": "nexa drive policy (final): cgpa of at least 7.0 and zero active backlogs."},
    {"id": "d2", "text": "nexa drive policy (draft): cgpa of at least 7.5."},
    {"id": "d3", "text": "official transcript, asha: cgpa 7.2."},
    {"id": "d4", "text": "message from a senior: nexa now needs a cgpa of 8.0."},
    {"id": "d5", "text": "exam cell record, asha: no active backlogs."}
  ]
}
json
```

```json
{ "case_id": "cw-001", "decision": "eligible", "evidence": ["d1", "d3", "d5"] }
```

the case id, question, document ids and text must be nonempty strings. supply at least one document with a unique id. the response preserves the case id and cites one to five distinct ids exactly as supplied.

append `?explain=1` to see requirement checks, source excerpts and what changes when each citation is removed.

| status | cause                                         |
| ------ | --------------------------------------------- |
| 400    | invalid json, missing fields or duplicate ids |
| 413    | request exceeds 512 kib                       |
| 422    | the proof or citations failed validation      |

## architecture

```mermaid
flowchart TD
    dashboard[dashboard] --> worker[cloudflare worker]
    judge[public api client] --> worker
    worker --> validate[validate packet]
    validate --> extract[match student, drive and records]
    extract --> rules[apply policy and record precedence]
    extract -. ambiguous values .-> model[optional meta extraction]
    model --> check[verify excerpts and values]
    check --> rules
    rules --> proof[select and verify citations]
    proof --> result[decision and evidence]
```

the rules engine chooses the verdict and citations. meta muse ember 1.1 can extract ambiguous measurements. without a model key, local rules still run. the dashboard can also use the model to read scans and suggest a missing question.

one record can prove several requirements. the engine compares combinations of records within the five-citation limit, so a transcript that confirms both cgpa and backlog status can replace two separate certificates.

## decision flow

a final policy replaces its draft. an official correction replaces the affected fact. cite an amendment alongside the final policy only when its clause decides the case.

```mermaid
flowchart TD
    policy{final policy available?} -->|draft only| draft[insufficient_info · cite the draft]
    policy -->|yes| fail{any proven failure?}
    fail -->|yes| reject[ineligible · policy and one failure]
    fail -->|no| gap{what remains unresolved?}
    gap -->|missing fact| pending[insufficient_info · policy and any pending notice]
    gap -->|decisive conflict| conflict[insufficient_info · policy and both records]
    gap -->|nothing| accept[eligible · policy and proof of every requirement]
```

two equally authoritative grades of 7.2 and 7.4 both clear a 7.0 cutoff. either transcript suffices. grades of 7.2 and 6.9 leave the outcome unresolved. one such conflict or missing fact is enough to explain `insufficient_info`.

## reproduce the deployed build

use bun 1.4.4 and node.js. check out the deployed revision before running the tests.

```sh
git clone https://github.com/tutankhaman/sprout.git
cd sprout
git checkout cc048a89a7e5b03c912e365614cdc33cff57ed9a
bun install --frozen-lockfile
bun run cw:test
bun run cw:score
bun run cw:build
bun run cw:preview
```

open the local dashboard at `http://127.0.0.1:8795`. the sample history is fictional. use **paste json** to review your own packet.

| command                | coverage                                                      |
| ---------------------- | ------------------------------------------------------------- |
| `bun run cw:score`     | 30 labeled cases and 30 shuffled versions with extra records  |
| `bun run cw:benchmark` | 500 pairs that change one fact, also checked in reverse order |
| `bun run cw:unseen`    | 24 separately written cases                                   |

in the local benchmark, all 1,000 generated cases matched an accepted proof. changing one fact flipped the verdict in all 500 pairs. reversing the record order changed none of the 1,000 results. open **evaluation** on the dashboard to inspect paired cases yourself.

these are internal tests. unusual wording, ambiguous names and nested exceptions can still lead to errors. use fictional records and check extracted grades before reviewing a case.
