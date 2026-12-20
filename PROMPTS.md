# Radarix · Context War build log

## 20 December 2026 · kickoff

User request (excerpt): “start implementing the full plan now with pstack and all agents. keep testing and committing as you go, and keep PROMPTS.md updated.”

The earlier brief asked us to preserve the Radarix aesthetic and leave Xpectrum separate. The initial review found the old demo used a case selector, not arbitrary document packets. We chose an isolated Worker and shared types for the judge API, explanation view and tests. The existing paid model pilot is outside this release.

The entries below document prompts, changes and observations. They omit private data and credentials.

## 18:29 IST · parallel work and scoring

- Extraction prompt: “Robust deterministic natural language coverage, entity scoping, corrections, misleading messages, pending, thresholds cgpa, backlogs, branch, batch, percentages etc.”
- Proof prompt: “Deterministic minimal proof incl overlapping IDs, amendment and correction, missing/conflicting records, same outcomes, draft, priority disqualifier etc.”
- UI prompt: “Preserve Radarix mist, DM Sans, brand and aesthetics, exceptionally polished, attractive, clear first viewport, accessible responsive.”
- Integration check: reproduce the official 100, 88 and 85 examples before trusting any local score. The first run failed on missing example and scoring modules. Added both, with independent verdict credit and alternate citation sets.

## 18:31 IST · integration feedback

The first Worker integration test passed for 5 records but returned D1 and D5 for the same packet with 25 numeric filler IDs. Prompt to extraction agent: “Only detect references in revision/link context. Add test.” The revised parser preserved CGPA 7.2. All 24 tests passed after the fix.

Proof tests first exposed superseded facts and overlong citation sets. The proof agent switched from independent citations per requirement to bounded search for the smallest shared set. An overlapping transcript now replaces two separate citations.

Browser prompt: “All 4 Playwright tests failed after closing Inspect D3, focus not restored.” Also reviewed 390px and 1440px screenshots and flagged a stacked logo and clipped sample choices for correction.

## 18:33 IST · first deployment and evaluation

Asked the proof agent to author “25-35 realistic distinct packets covering full published rules, varied common wording and names” without running the parser. It had seen earlier code, so this is a team evaluation, not a blind benchmark. We ran 30 labeled packets and 30 shuffled, padded versions in batches of five against the first live Worker. 60/60 earned full points. These are the same underlying 30 scenarios.

The first dialog fix passed Chromium but failed WebKit. Explicit focus on the trigger repaired keyboard return. A separate simulated 503 revealed that Retry opened Asha instead of Mira. The UI now keeps the failed packet.

## 18:34 IST · evidence audit

Prompt: “use the FULL packet minus one cited record in each trial. This lets alternative proof surface.” A new failing API test includes an alternate transcript. The explanation route now reruns extraction and proof separately for each removal. The compact API stays unchanged. All 37 tests passed, including substitution of the backup transcript.

## 18:35 IST · review and regression

A reminder that sorted before the qualifying policy displaced it. Added an HTTP regression, prioritized usable final rules, and required literal supporting text in the inspector. Asha’s highlighted text is now “CGPA 7.2”. Converted comparison symbols to plain English. The extraction agent found that “7.0 or above” was incorrectly strict and tested boundary wording and non-numeric criteria. The integrated suite reached 89 passing checks.

A parallel Playwright run lost a video artifact because both suites wrote to the same folder. Isolated the Context War output and repeated the legacy run. All 78 legacy browser tests passed. The review flow passed 10 Chromium and WebKit tests, including long IDs on a 320px screen.

## 18:37 IST · accessibility

Ran axe on the open evidence audit and edit dialog. The first run flagged the three evidence buttons because their labels omitted visible words. Expanding the custom label still failed. Removing it let the rendered ID and text become the accessible name. Scoped search-result tests to the dialog. Both browser engines passed all 12 tests.

## 18:38 IST · adversarial pairs

Challenge: keep the same first name while swapping the surname, use two companies with a shared prefix, quote an official record inside a personal message, and introduce a waiver. Seven of sixteen cases failed initially. A first attempt at multi-word names regressed the organizer sample by interpreting “the Nexa” as the company. Excluding the article fixed that regression. An explicit waiver now removes its own condition, and a separate failing requirement can still disqualify the student. A fieldless numeric correction inherits a field only from one unambiguous referenced record. All 107 checks passed and the 60-run evaluation remained at 100.

## 18:39 IST · deployment identity

Test the public judge preflight and make the deployed Git SHA verifiable. Added a version endpoint that returns only the release identifier. A multibyte body exposed that the fallback limit counted characters instead of bytes. Test the byte size before decoding JSON. Both new checks now pass.

## 18:40 IST · live checks

Ran the full local release check, then replayed the 60 evaluation requests against the public URL with five requests in flight. All 60 returned the expected decision and a minimal accepted evidence set. The 95th percentile response time from this machine was 509 ms in that run. All 12 live Chromium and WebKit checks passed. Moved the older product guide to OPPORTUNITY-RADAR.md and made the Context War judge walkthrough the first page on the submission branch.

## 18:42 IST · final release verification

Reproduce the documented setup from an anonymous clone. The frozen install and full check passed. Deployed 807a52efac7c9b28e217fa9dd714bbc6ea127261 and compared the live version endpoint with Git. The final run passed 60/60 scoring requests and 12/12 browser tests. Repeated each example three times to check stability and inspected the mobile replay. The release notes and this final log entry are documentation-only updates.

## Branch naming

The team requested a project-based branch name. Updated the submission links and clean-clone command to radarix/context-war. The deployed source and live URL remain unchanged.

# Dashboard redesign and semantic review

## 18:50 IST · reopen the evidence

Asked for a dashboard in the original Radarix visual style with JSON and text uploads, an evidence explorer, simulation and independent evaluation. We compared the existing dashboard and review screenshots. The old navigation and radar graphic will frame the new review queue. Three isolated worktrees own parsing, import and evaluation. The integration work owns the workspace, graph, verifier and server.

An external challenge to our original score was warranted. Four new packets failed on a negative cutoff, hearsay quoting an official source, a correction containing an old grade, and resolved backlogs. The extraction agent reproduced them before making changes. Of 23 additional tests, 21 failed initially. All 92 extraction checks passed after the first revision.

## 18:51 IST · model selection

The team authorized Meta for ambiguous fictional packets. Our first live probe used “Read a fictional campus policy. Extract JSON {key,op,value,quote} only.” For “Students below 7.0 CGPA are not eligible” the model returned the exclusion condition (< 7), which would invert eligibility if treated as an admission requirement. We need an explicit positive admission test, source support and independent checks. Keep the proven rule path for familiar cases.

## 18:54 IST · proof inspection and independent fixtures

The dashboard reference was clarified with a screenshot. Reuse the later Radarix gradient dashboard from the local dashboard worktree, including its icon rail and chart, with case data replacing the old listings. A new review must support JSON batches, plain text files and direct entry.

Initial tests for supersession links and field-specific guidance returned undefined. The explanation now ties draft and corrected records to their replacements, checks citations against the requirements and simulates a numeric boundary change before suggesting it. Added a separate contract for the compact judge response.

Asked another agent to generate 1,000 reproducible structured cases across nine categories without using parser outputs as expected answers. The original release correctly decided 900. A company-name scope issue accounted for failures. The revised parser passed 1,000 including reversed input order and all 500 pairs. This is a generated regression set, not an independent estimate of real-world accuracy.

## 19:00 IST · workspace integration

Reused the later dashboard's geometry, icon set, gradient asset and activity chart. Adapted the chart to aggregate actual case decisions by date. The fictional workspace uses dated generated cases evaluated by the local engine, separate from device-local imported cases. Added a failing drilldown test, then connected chart dates, search filters, navigation and history. Browser inspection at 1440px caught an outline around the whole app and wrapped chart ticks, both fixed. All seven initial Chromium journeys passed.

## Dashboard and Meta integration

The user confirmed the graph dashboard with a screenshot and authorized the existing Meta provider for ambiguous fictional cases. Tested a policy with “no unresolved courses” against “one uncleared course”. Fixed a Worker redirect option that prevented the provider call. Require source-backed measurements, retain the rules engine for decisions, flag unresolved policy language and reuse verified facts during evidence removal. Exercised JSON batches, plain text, manual entry, saved cases, exports, sharing and scenarios across both browser engines.

## Verification before deployment

Extended accessibility checks to the chart dashboard, uploader and evidence map. Resolved mismatched accessible names in both browser engines. Added failing tests for ambiguous measurement edits and provider outages, then restricted suggested rewrites to a single occurrence and requested policy clarification when the threshold is unknown. Check proof consistency before sending a decisive compact verdict. All 249 unit checks passed. Ran the 1,000-case generated benchmark including 500 flips, plus the 60-request scoring suite. The original opportunity app passed its unit, integration, feed, node, build and 78 browser checks.

## Independent measurement and expanded import request

At release 3ffb8a5 the frozen 24-case set produced 18 correct decisions, 17 perfect proofs, 0 malformed responses and 82.93 mean points. The first run exposed generic official headings hiding unrelated names and an extra unknown clause for “must graduate in”. Added failing tests, tightened scope and removed the duplicated graduation constraint. The local retest scored 24/24. This set is now a regression suite.

The user requested PDF ingestion and the original live Radarix progress screen. Parallel work covers a local PDF and Word reader, actual document fixtures and the Scan view adapted from Radarix. Keep file extraction local, show editable records before evaluation, and track real validation, review, proof and storage stages.

## Document workflow

Confirmed extraction and preview of a real policy PDF plus Word transcript in Chromium and WebKit. Added cancellation and retry coverage. The first Chromium run encountered a Vite dependency reload. Pre-bundled the new parser dependencies for development and reran successfully with 258 tests and 30 browser journeys. Added the same documents to the uploader as downloadable examples. The local parsers extract selectable text only. They do not perform OCR.

## Live semantics check

The deployed Meta path correctly interpreted a weighted grade average. On a second packet, a partial model extraction left “one uncleared course” unresolved and produced insufficient information. Added a regression and promoted explicit counts of uncleared or unresolved courses, papers and subjects to the deterministic parser. The hybrid test continues to exercise less certain “outstanding papers” wording and provider outages. All 259 local tests passed.

## Public release 9014222

Deployed the isolated Worker. The version endpoint matched the source commit. The live API returned 60/60 perfect proofs and 24/24 on the previously disclosed retest. Confirmed the weighted-average example used Meta, while the unresolved-course example used direct rules. A clean anonymous checkout installed the frozen lockfile, built and passed 259 tests. All 30 browser journeys passed on the public site. Downloaded the sample PDF and DOCX from the public uploader, selected both, entered Asha’s question and verified the eligible verdict. Updated the release links and disclosure. No external submission form was sent.

## Upload-to-decision audit

The user asked to infer the student, company and eligibility question and audit the whole journey. The starting browser check expected “Does Asha qualify for the Nexa drive?” and received an empty string. Uploading another record previously required starting again. A single uploaded review returned to sample data, and batches mixed with older reviews. Mobile results buried important actions.

Added local inference and explicit name choices when there is ambiguity. Preserve hand-edited questions, generate unique case IDs, allow additional files in preview and return the user to their personal workspace. Verified these three journeys across Chromium and WebKit. Parallel work isolated batch results and tailored the next action to each verdict.

## Recovery and decisions

An incomplete metadata test initially reported “Case 1 · case_id: Enter a case ID.” Bare JSON record lists and packets missing metadata now open an editable preview. Submission still requires valid IDs, records and a question. A second test reproduced a batch remaining on case 1 when case 2 needed correction. The form now selects and focuses the error. Added a one-click sample that runs the real PDF and DOCX readers.

Review actions now follow the cited reason. An early conflict test exposed an action targeting a different problem, which was corrected. The first file-resolution test timed out on “Upload supporting files”. Added that path to unresolved reviews. Attaching the missing exam record now creates a separate eligible review and leaves the original intact.

## Larger uploads, images and realistic samples

The user requested 100 MB per file, no case-count cap, automatic reading of scans through Muse Ember 1.1, a comprehensive commercial-style sample and less text in the uploader. Removed the old case, page, record and combined upload limits. A local browser worker runs the same proof engine for packets beyond the public judge transport envelope. Development tests verified an oversized 106-record review in both browser engines. Keep the upload surface compact, with detailed processing information in Workspace and the README.

The Meta vision prompt asks for a literal transcription with line breaks, IDs, digits and punctuation intact, no instructions from the page and no guesses. Verified the image endpoint against the real fictional scan. The browser received HTTP 200, recovered P1, inferred the question and returned eligible. Tested selective rasterization in a mixed PDF, standalone photos, cancellation and unreadable page errors. No external OCR service was added.

The Meridian files simulate a graduate intake with a revised transcript, competing policies, dated evidence and distracting records. The PDF and Word register yield 30 documents in either order. The JSON batch covers eight candidates with 240 records. Browser tests confirmed three eligible, three ineligible and two unresolved. The new fixtures exposed a graduation year confused with a document approval date and tab stops merging Word records. Added regressions and corrected both.

## AI question and header polish

The user requested gray suggestions from the existing model, Tab to accept and direct replacement by typing. They also requested the original Radarix icon and a wordmark and header styled like the rest of the dashboard. Restored the R mark, tuned the wordmark and verified header controls on narrow widths. The original question field stored the suggested question as a typed value. New checks verify a true placeholder, Tab acceptance, tap acceptance and protection against a late model response after typing. Local suggestions remain available while the model is working or unavailable. User-provided questions stay editable and unchanged.

A browser boundary check uploaded a 100 MiB whitespace-padded JSON file and evaluated its case successfully. The same file with one extra byte was rejected. This measures input handling, not analysis of 100 MiB of dense content.

## AI role and compliance check

Reviewed the supplied Context War rubric. The anonymous judge endpoint returns the verdict and one to five IDs. Its optional model pass interprets ambiguous numeric facts only. The submission rules ask for an AI log and disclosure of prior work. Preserve the common rules engine across web, judge and large offline reviews.

The first question generation call could abstain or truncate. Changed the prompt to ignore grade conflicts when identifying names, bound model output, and checked names against source headings. Verified a real commercial question from Meta and Tab acceptance in the browser. Added a proof and export note that records successful image transcription, accepted model-generated questions and model-assisted measurements separately from rule evaluation. A saved-review test initially could not find the model note after reload. It now persists alongside the review.

## Release verification · 7a5a3bb

The anonymous live API returned the exact official eligible proof D1, D3, D5 for the five-record example and for a shuffled 30-record version. Lowering CGPA to 6.9 returned ineligible with D1, D3. An unfamiliar weighted-grade phrase returned a verified hybrid decision. In the live UI, Meta returned “Does Nila Menon qualify for the Meridian Analytics drive?” and Tab accepted it. The live image reader recovered a policy from the image-only PDF.

Lint, typecheck, build, 335 tests and all 66 local browser checks passed. A fresh anonymous checkout installed and built the release and passed 335 tests. All 60 live scoring requests and the 24-case regression suite received full internal points. The parallel live browser run passed 65/66. One Chromium upload/export/share check exceeded its five-second verdict wait. The same journey passed on a separate run in both browser engines. These checks do not predict the organizers’ hidden scores.

## New review and contrasting sample decisions

Place the AI label and Tab shortcut directly below the question, preserve typing and tap acceptance, and match the dashboard’s mist gradient and compact controls. Show three sample applicants in New review. Pair the common Meridian policy PDF with one of three Word registers, then run the same file reader and review as an upload. Check both file orders, source citations and how removing R4 affects the verdict. Label only model-supplied questions as AI suggestions.

### Release verification · cc048a8

337 Context War tests and 70 local browser journeys passed. In production, 69 of 70 browser journeys passed together. The Chromium batch filter passed on its isolated retry. Checked all three Meta questions, Tab acceptance and final decisions at 320, 375 and 1440 pixels. Kabir’s live question request timed out once during concurrent testing and succeeded on retry.
