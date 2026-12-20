# Context War reviewer experience

A reviewer needs to answer three questions quickly. **Does the student qualify? Which records prove it? What would change the decision?** Radarix keeps the verdict and next action in the review, with the full packet, evidence map and simulations available for deeper inspection.

[Decision rules and examples](context.md) · [Runtime and data handling](architecture-and-flow.md)

## Start from the dashboard

The [dashboard](../src/context-war/ui/Dashboard.tsx) opens on a sample workspace with fictional history. **My workspace** shows the reviewer’s imports on this device. The Radarix mark returns to the dashboard. The navigation rail offers **Dashboard**, **Cases**, **In review**, **History** and **Workspace**. The header gives access to **Evaluation** and either **Paste JSON** or **New review**, depending on the current screen.

| If the reviewer wants to… | Start here                                                        | What happens                                                                   |
| ------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Review documents          | **New review** or the dashboard drop area                         | Opens the import flow. Dropping files starts reading them.                     |
| Inspect a known example   | **Recent reviews → Official correction**                          | Opens Mira’s case, where the corrected grade changes the verdict.              |
| Find unresolved cases     | **In review** or **Needs attention**                              | Shows cases that need clarification or additional evidence.                    |
| Investigate a trend       | **Review activity**                                               | Choose 7, 14 or 30 days. Select a day to open its cases.                       |
| Check totals              | **Cases reviewed**, **Eligible**, **In review** or **Ineligible** | Opens the matching case list. The counts and chart use the selected workspace. |

**In review** is the list label for an insufficient-information decision. It does not mean the engine is still processing the case.

## New review

The [import dialog](../src/context-war/import/ImportCases.tsx) keeps the main action above the samples. File-format details and downloads sit behind a disclosure. The three input modes support different starting points.

- **Upload files** accepts PDF, DOCX, TXT, Markdown, JSON, PNG, JPG, JPEG and WebP. The drop area shows 100 MB per file. The enforced limit is 100 MiB. Digital text is extracted in the browser. Images and scanned PDF pages may be sent to Meta for transcription.
- **Paste JSON** accepts a packet, a batch or an array of records. Preview when you want to edit first. A complete packet can go straight to evaluation. Missing metadata opens the editor.
- **Manual** starts with a generated case ID, a question field and an editable record. Add records or supporting files as needed.

For a guided trial, select **Nila Menon**, **Kabir Das** or **Leela Sen**. Each row shows its expected outcome and loads the corresponding PDF and Word files. The reviewer can inspect all 30 extracted records before submitting. **Try 8 cases** opens a separate batch. See the [expected proofs](context.md#try-all-three-outcomes-with-documents).

### Reading and preview

The full-screen [progress dialog](../src/context-war/ui/ReviewProgress.tsx) puts the active stage in the centre over the mist background. File import moves through **Extracting text → Organizing records → Preview and edit**. Counts show files read and records found. A scan can display its current page. The highlighted row follows reported work. It does not estimate time remaining.

The preview shows the case ID, question and record count before the editable records. In a batch, use the case selector to switch packets. Correct transcription errors, edit IDs, add files or remove a duplicate before evaluation.

| Question state              | Reviewer experience                                                                                                                                                           |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Supplied in the packet      | The question is editable and already populated.                                                                                                                               |
| One clear student and drive | A gray suggestion appears in the empty field. A local suggestion can appear while the model request is pending.                                                               |
| Verified model suggestion   | **AI suggestion** appears directly below the field. Press **Tab** on a keyboard or use **Accept**. Typing replaces the suggestion and protects the edit from a late response. |
| Multiple candidates         | Choose the student or drive from the available names, or type a question.                                                                                                     |
| No usable suggestion        | Add the missing policy or student record, or enter the question directly.                                                                                                     |

The [question field](../src/context-war/import/SuggestedQuestion.tsx) takes focus for a desktop suggestion. Touch users can accept without a physical keyboard. The reviewer can also select **Evaluate case** to use the current suggestion directly. A separate acceptance click is optional.

### Evaluation and results

The action reads **Evaluate case** or includes the batch count. The [review stages](../src/context-war/import/workflow.ts) are **Validating records → Checking eligibility → Verifying citations → Saving to this device**. Cancellation is available before the saving step. A validation error selects the affected case and brings its invalid field into view.

One case opens its decision. Multiple cases open **Batch results** for that upload, with unresolved items first. Search, filter by decision or change the sort order. **Show more cases** expands the list. Browser Back returns from a case to the previous list and its filters. **View all saved cases** widens the scope beyond the current upload.

## Read a decision

The [review pane](../src/context-war/ui/ReviewPane.tsx) gives the question, verdict and reason priority. The requirement checks distinguish a pass, failure, missing fact and conflict. Each has its supporting IDs. Open a cited record to read the source, or use **All records** to search the full packet by ID or phrase.

| Decision                     | What to inspect                                                           | Next action                                                                                                         |
| ---------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **Eligible**                 | Confirm that all applicable requirements are covered.                     | Inspect the proof or use **Change one fact** to test the boundary.                                                  |
| **Ineligible**               | Find the decisive requirement and the authoritative value that failed it. | When offered, **Try threshold** opens a proposed change for inspection. Run it as a scenario.                       |
| **Insufficient information** | Determine whether a fact is missing or authoritative sources disagree.    | Use **Add missing record** or **Add correction** when offered. Upload supporting files to create a separate review. |

### Three ways to inspect the same case

1. **Review** shows the explanation and cited sources. Expand **Test evidence** to see what the engine would decide if each cited record were absent. Another record may provide an alternative proof.
2. **Evidence** opens the [evidence map](../src/context-war/explorer/Explorer.tsx). Switch to **Minimal proof** to isolate the cited records. Inspect links between originals and corrections. Return to the full set to see why another record was excluded.
3. **Scenario lab** supports what-if changes. From a source, choose **Edit record**, change one value and select **Run again**. Compare the resulting verdict and citations. **Reset** restores the baseline. Simulations do not overwrite the saved case.

For a concrete walkthrough, open **Official correction**, inspect T2 and change 7.3 to 7.9. Run the scenario, compare the evidence and reset. For a missing-record example, upload a policy and passing grade that lack the required backlog clearance. Add the exam record as a file and confirm that the original review remains accessible.

### Report, share and evaluate

**Export report** downloads a text file with the question, case ID, decision, reason, checks, cited text and method. **Share** creates a link containing the complete packet. Anyone with the link can read it. Use fictional data. For oversized links, keep the original input files alongside the report. The text report includes cited records and omits uncited source text.

**Evaluation → Run evaluation** checks paired cases and reverses the order of their records. Inspect a row to compare the expected and actual proof. **Run next sample** starts another set. This screen measures the system on test cases, separately from the reviewer’s case history.

## Recovery paths

| Situation                     | How to recover                                                                                                          |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Locked or unreadable document | Use the filename in the error to identify the file. Provide an unlocked copy, a clearer scan or plain text.             |
| Invalid JSON or duplicate ID  | Correct the syntax or the identified record. Keep IDs distinct within each packet and case IDs distinct within a batch. |
| Missing student or policy     | Use **Add files** in the preview. After a decision, add the missing evidence from the review.                           |
| Review request fails          | Retry the same packet. Confirm that the case ID and records still match the selected case.                              |
| Filters return no cases       | **Clear filters** restores the list within its current scope.                                                           |
| Device storage unavailable    | Keep the tab open and export the results before leaving. The app cannot guarantee recovery after reload.                |

## Visual and accessibility checks

The [base styles](../src/context-war/ui/style.css) use DM Sans, dark ink `#142329`, muted text `#52616d`, green `#006556`, lime `#e2f59e` and an off-white canvas `#f8faf6`. The mist artwork groups the dashboard summary, upload target and progress screens. White record panels keep lengthy source text readable.

- Check desktop and narrow layouts. The [import styles](../src/context-war/import/import.css) stack fields and move record text below its ID at 560 px and below. Keep the evaluation action reachable while the record list scrolls.
- Use the keyboard to open a record, close it and confirm that focus returns to the trigger. Check the visible focus outline, the accessible names of icon buttons and the active step announcement.
- Verify that the verdict and requirement states are readable without color. With reduced motion enabled, confirm that the active progress step stays legible without relying on animated transitions.
- Repeat the upload, suggestion, evidence and recovery paths in Chromium and WebKit. The [accessibility](../tests/context-war/accessibility.spec.ts), [suggestion](../tests/context-war/suggestion.spec.ts), [batch](../tests/context-war/batch.spec.ts) and [upload journey](../tests/context-war/friction.spec.ts) tests cover these interactions.
