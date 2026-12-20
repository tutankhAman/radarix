# Radarix · Context War

These are edited prompts based on my Radarix chats and build notes. I’ve grouped follow-ups together and worked some of the tests we ran back into the prompts. The notes under each prompt cover what we tried and what changed. [Submission notes](SUBMISSION.md) cover the parts we reused.

## what would actually win this?

> okay, read the problem statement and judge our submission like a hackathon judge on a scale of 1–100. where exactly would we lose marks? if we get the decision right but cite the wrong records, how much do we lose?

We used the three published scoring examples as a check. The scorer had to reproduce 100, 88 and 85. We also tested whether a different valid set of records could prove the same decision.

> we can iterate upon the whole radarix. make me a full implementation plan using the existing repo. include the ux flow as well. what does a placement officer do from the time they get the files to the point where they can defend a decision?
>
> would we also need to edit the xpectrum workflow here? can we run the whole thing on cloudflare workers itself or do we need a separate vps?

We kept Xpectrum separate. The dashboard and the public judge API use the same decision engine on Cloudflare Workers.

> yes, start implementing the full plan now with pstack and all agents. split up the work so someone else is testing the cases while we build it. keep testing and committing as u go, keep PROMPTS.md updated and keep telling me the percentage progress.

## are we actually proving the decision?

> is this all we were supposed to build? how are we even supposed to win with this? take the example they gave us and make it a proper 30 record case. shuffle it, add irrelevant records and tell me if we still get the exact same proof.

The five-record example passed. Adding 25 records with numeric IDs dropped D3 from the proof. The parser was treating numbers in the text as references to other records. We narrowed that check to wording that actually links or revises a record. The shuffled case then returned D1, D3 and D5.

> secondly, how do we know we actually need all the records we’re citing? remove one and run the whole case again. what if there’s another transcript elsewhere in the files that proves the same thing?

We added a second transcript to the test. Removing one citation could leave the verdict unchanged because another record took its place. The evidence view now shows what happens when we remove a record from the full case.

> get another agent to write cases without looking at how we’re solving them. try two students with the same first name, a draft with a higher cutoff and a student quoting an official notice. tell me which ones break and why.

One failure was a reminder displacing the final policy just because it sorted first. We added a test through the judge API and changed how the engine selects the applicable policy.

## where are we using the ai?

> where are we using the ai? are we complying with the problem statement? use meta itself. show me a case where the wording actually makes a difference and tell me how we verify what the model gives us.

We tried “Students below 7.0 CGPA are not eligible.” Meta returned the condition for rejection, CGPA below 7.0. Using that as the qualifying rule would reverse the decision. We changed the extraction prompt to ask what qualifies a student and checked the answer against the source.

Meta helps interpret unfamiliar wording, read scans and suggest the review question. The decision engine checks the requirements and selects up to five supporting records. The public judge response contains the verdict and record IDs.

## i meant the dashboard with all the graphs

> from the dashboard, i meant the one we had with all the graphs. i’ve attached what we had. keep the gradient, the radarix icon and the side navigation. if i click on the graph, can i see the actual cases behind that number?

We connected the chart and counts to filtered reviews. We tested opening a case and going back to the same filtered list on desktop and mobile.

> give the option for proper file ingestion, like pdfs, word files etc. once the upload is done i need the live step workflow showing like we had earlier. if one file fails, do i have to start all over again?

When we simulated a server error, Retry opened Asha’s case instead of Mira’s. We fixed it to keep the packet and tested the same flow again. We also fixed keyboard focus after closing a record in WebKit.

## tell me what am i supposed to do after upload?

> i want u to audit the whole ux flow from upload to the results and the decision. try it with just the files, no case id or question. where does the user get stuck? make it as easy as possible.
>
> no need to explain everything at upload, we already have too much unnecessary text going on.

The first thing we got was “Case 1 · case_id: Enter a case ID.” Radarix now generates the ID and opens an editable preview. When the second case in a batch needs attention, the form goes straight to that case and focuses the field.

> if the result says insufficient information, what exactly am i supposed to upload next? let me add the missing file from there itself. i should still be able to go back and see the original decision.

We tried a case with a grade but no backlog clearance. Adding the exam record produced a separate eligible review. Going back still showed the original unresolved case.

> let’s be generous with the upload. 100 mb per file, no case count limit. muse ember 1.1 can already read images, so why would we need a separate ocr? try a scanned pdf and a photo as well.

We tested a scan, a photo and a digital PDF. The digital PDF used local text extraction. For scans, we asked Meta to preserve IDs, digits and line breaks and leave unreadable text unresolved. A 100 MiB JSON file passed. One extra byte triggered the size check.

## why am i typing the question if we already have the files?

> auto generate the question using the ai model we have, based on the files uploaded. keep it greyed out so i can press tab to accept it or just start typing over it. what happens if i’ve already started typing by the time the ai responds?

We delayed the response in a browser test and typed a question. The typed version stayed in place. For files mentioning multiple students, the preview asks which student to review.

> the tab to accept option must be just below the input bar itself. mention that it’s an ai suggestion. also polish the new review pane, keep it minimal and match the rest of the dashboard.

We checked keyboard acceptance and tapping on mobile. Only a question returned by Meta gets the AI label. If the request times out, the local suggestion stays available.

## give me three proper sample cases

> the sample files have way too little content. i need something comprehensive, like what a placement office would actually receive. we already have the eligible one. give the user two more to try, one ineligible and one with insufficient information.
>
> use the same policy for all three. i want to see which record changes the decision. run the actual pdf and word files through the upload flow and try them in both orders.

Each pair produced 30 records. The deciding difference was in the register.

| Applicant  | What changed                                                | Result                   | Proof          |
| ---------- | ----------------------------------------------------------- | ------------------------ | -------------- |
| Nila Menon | A correction raised 7.48 to 7.51, clearing the 7.50 cutoff. | Eligible                 | P3, R4, R5, R6 |
| Kabir Das  | A correction lowered 7.54 to 7.49.                          | Ineligible               | P3, R4         |
| Leela Sen  | Two equally authoritative records gave 7.63 and 7.46.       | Insufficient information | P3, R3, R4     |

We also removed R4 in each case and checked that the decision changed.

## did we test the deployed version as well?

For [cc048a8](https://github.com/tutankhAman/sprout/tree/cc048a89a7e5b03c912e365614cdc33cff57ed9a), 337 Context War tests and 70 local browser checks passed. On the live site, 69 of 70 browser checks passed together. The Chromium batch filter timed out and passed on its own. In a separate phone-width check, Kabir’s AI question timed out once and came through on retry.
