# Context War architecture and data flow

Radarix has two entry points. A judge posts a complete packet to a Cloudflare Worker. A reviewer builds a packet in a React application and asks for a detailed explanation. Both execute [analyze](../src/context-war/analyze.ts). A browser Web Worker runs the same function locally for large interactive reviews.

[Product and scoring](context.md) · [Interaction guide](ui-ux.md) · [Source tree](../src/context-war)

## Runtime boundaries

| Boundary            | Responsibility                                                                                            | Implementation                                                                                                                                             |
| ------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser             | File reading, selection of student and drive, editable drafts, batch coordination, charts, review history | [React entry point](../src/context-war/ui/main.tsx), [imports](../src/context-war/import/ImportCases.tsx), [workspace](../src/context-war/ui/workspace.ts) |
| Cloudflare Worker   | HTTP validation, model credentials, judge responses and detailed reviews                                  | [Router](../src/context-war/worker.ts), [deployment config](../wrangler.context-war.json)                                                                  |
| Shared TypeScript   | Zod contracts, record classification, rule application, proof selection and explanation                   | [Types](../src/context-war/types.ts), [analysis](../src/context-war/analyze.ts)                                                                            |
| Browser Web Worker  | Detailed analysis off the main thread, without a model credential                                         | [Large review](../src/context-war/ui/large-review.ts)                                                                                                      |
| Meta Muse Ember 1.1 | Page transcription, question suggestions and selected ambiguous measurements                              | [Vision](../src/context-war/vision.ts), [questions](../src/context-war/question.ts), [semantic extraction](../src/context-war/semantic.ts)                 |

Vite builds the web application into `dist-context-war`. Wrangler serves those assets and sends `/api/*` to the Worker first. The Worker does not store review packets in a server database. The hosted application needs no separate VPS.

## Judge contract

**POST `/api/context-war`** accepts one JSON packet. Every string below must contain non-whitespace text. The document array must be nonempty, and IDs must be unique within it. The endpoint accepts shorter examples as well as the 30-record challenge packets.

```json
{
  "case_id": "CW-001",
  "question": "Does Asha qualify for the Nexa drive?",
  "documents": [
    {
      "id": "D1",
      "text": "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs."
    },
    { "id": "D2", "text": "Nexa drive policy (draft): CGPA of at least 7.5." },
    { "id": "D3", "text": "Official transcript, Asha: CGPA 7.2." },
    {
      "id": "D4",
      "text": "Message from a senior: Nexa now needs a CGPA of 8.0."
    },
    { "id": "D5", "text": "Exam cell record, Asha: no active backlogs." }
  ]
}
```

The default success response contains exactly three fields.

```json
{ "case_id": "CW-001", "decision": "eligible", "evidence": ["D1", "D3", "D5"] }
```

The decision is one of `eligible`, `ineligible` or `insufficient_info`. The evidence array contains one to five distinct input IDs. Adding `?explain=1` requests a review with the summary, requirement checks, source quotes and reasons, engine mode, verification, removal trials and any available guidance.

| HTTP status | Judge endpoint behavior                                                                    |
| ----------- | ------------------------------------------------------------------------------------------ |
| 400         | JSON decoding or schema validation failed. The first schema issue includes its field path. |
| 405         | The judge route requires POST. OPTIONS preflight returns 204.                              |
| 413         | The declared or actual body exceeds 512 KiB.                                               |
| 422         | Analysis could not return a supported answer that passes the response checks.              |

Errors carry an `error` string. The judge handler allows cross-origin requests and sets `Cache-Control: no-store`. Unknown API paths return 404. **GET `/api/examples`** serves the sample packets. **GET `/api/version`** returns the configured release commit or `local`.

## From files to packets

1. [Read files](../src/context-war/import/parse.ts). Enforce 100 MiB per file and a separate expanded-text guard. JSON can supply packets, a batch or bare records. Combine non-JSON documents in the selection into one additional case. Named sections such as `[D1]` and `T2:` provide IDs. Otherwise use the filename as the starting point.
2. [Read digital PDF text](../src/context-war/import/pdf.ts) page by page with PDF.js. Render a page for transcription if it has no usable text or only a page number. For [DOCX](../src/context-war/import/docx.ts), fflate and saxes read the main Word document XML. Embedded images in a Word file do not automatically take the PDF scan path.
3. [Prepare drafts](../src/context-war/import/draft.ts). Preserve supplied questions and IDs, generate missing case IDs and infer student and drive candidates. Let the reviewer resolve ambiguity. Validate the edited packets, including duplicate case IDs within a batch, before evaluation.
4. [Choose the execution path](../src/context-war/ui/workspace.ts) per packet. At most 100 records **and** at most 512 KiB of serialized JSON use the hosted explanation endpoint. Exceeding either threshold sends the packet to the browser Web Worker. The 100-record routing threshold belongs to the UI. The public API enforces its own byte limit.
5. [Coordinate the batch](../src/context-war/ui/main.tsx) in groups of up to four concurrent evaluations. Wait for the group before advancing. Check every returned case ID, decision and citation set against the corresponding input before attempting to save the batch. A failed evaluation aborts the run. An IndexedDB write failure keeps completed results in the tab and warns the user to export them.

A large upload can still make requests for scanned pages or a missing question before local evaluation. The local route only removes the remote measurement pass. Available memory, document expansion and browser storage constrain large reviews even without a fixed UI case count.

## Model calls and failure behavior

The Worker reads `MODEL_API_KEY` from its environment. Keep this secret out of client bundles and packets. Each call has a separate purpose and timeout.

| Purpose                                | Data sent                                                                                                                                             | When unavailable                                                                                                                    |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| POST `/api/read-image`                 | One prepared page image. The browser renders a bounded frame. The provider call has a 20 s timeout.                                                   | An unreadable image or failed request surfaces an import error. Supply a clearer image or a text record.                            |
| POST `/api/suggest-question`           | The browser sends up to 60 excerpts of 1,000 characters each. The service selects up to two policy and four student records. Provider timeout is 4 s. | A clear local suggestion remains usable. Otherwise the reviewer can select names or type a question.                                |
| Measurement extraction inside analysis | One to eight candidate records with ambiguous measurements. Provider timeout is 5.6 s. This is the only model path for a judge packet.                | No key, no candidates or more than eight candidates selects local processing. A failed provider call falls back to rule extraction. |

A successful semantic call uses the `hybrid` engine mode. The other modes are `local` and `fallback`. These describe the measurement pass. The UI records question and scan assistance separately. A successful transcription alone does not imply a hybrid verdict.

## How the engine produces a review

1. [Extract](../src/context-war/extract/index.ts) the question scope and classify each record as final, draft, amendment, official, correction or other. Keep the original ID, source excerpt, clauses, facts and replacement links.
2. [Refine](../src/context-war/semantic.ts) selected measurements. Check model output against supported fields, source IDs, literal text and allowed values. Preserve detected but unresolved policy thresholds as gaps.
3. [Prove](../src/context-war/proof/index.ts) the decision. Resolve amended clauses and corrected facts. A conclusive failure of a mandatory condition is sufficient for rejection. For a supported either/or condition, one verified pass satisfies it and rejection requires both routes to fail. When a branch changes the cutoff, resolve the branch only if it can affect the outcome. Otherwise check for missing or conflicting evidence and search for a joint proof of all passes within five IDs.
4. [Verify](../src/context-war/proof/inspect.ts) the proof. Analysis rejects failed verification for a definitive verdict. Every verdict, including an unresolved one, must pass the ID count, uniqueness and membership checks.
5. For a detailed response, remove each cited record in turn from the full packet and re-extract the remainder. Retain validated additions only where the record kind and replacement links still match. Recompute the verdict without another model call. The audit can reveal an alternative proof. A single-record packet has no removal trials.

## Persistence and sharing

The workspace writes entries to the `reviews` store in the browser’s `radarix-reviews` IndexedDB database. A generated key identifies a saved review separately from the supplied case ID. Each entry includes a timestamp, packet, result and available assistance metadata. Sample history is generated separately. Scenario edits do not overwrite the original saved review.

**Share** encodes the packet as base64 in the URL fragment. Anyone holding the link can read its contents. Opening the link validates the packet and opens the JSON import flow. The link builder rejects packets above 45,000 UTF-8 bytes. Keep the source files if you need to reproduce a larger packet. Use fictional data even when working locally.

## Reproduce a change

Run `bun install --frozen-lockfile` and `bunx playwright install chromium webkit` from the project root. Start `bun run cw:preview` on port 8795. For hot reload, run `bun run cw:dev` in another terminal. The Vite proxy sends API calls to the preview.

Run `bun run cw:check` with the preview stopped, or set `CW_URL` to a running instance. The command covers lint, type checking, Context War tests, scoring, a production build and browser journeys. Use [Worker tests](../tests/context-war/worker.test.ts) for HTTP behavior, [hybrid tests](../tests/context-war/hybrid.test.ts) for model boundaries and [workspace tests](../tests/context-war/workspace.test.ts) for browser state.
