# Radarix · Context War submission

**Problem** — Context War

**Public source** — [Context War branch](https://github.com/tutankhAman/sprout/tree/radarix/context-war)

**Live URL** — [Radarix](https://radarix-context-war.tutankhaman.workers.dev/)

**AI usage log** — [PROMPTS.md](https://github.com/tutankhAman/sprout/blob/radarix/context-war/PROMPTS.md)

## Notes to paste into the entry

Radarix resolves conflicting campus records into a decision with at most five citations. Choose New review → Try sample files → Evaluate case. Nila’s original transcript fails the 7.50 threshold. The corrected 7.51 clears it. Open Evidence → Minimal proof to inspect the four deciding documents, then remove R4 to see why it matters. Try 8 cases opens a second demonstration with 240 records.

Use branch radarix/context-war at deployed commit 7a5a3bb1cf30d034b6b7ad98492adabb6b5636ff. The judge endpoint is POST /api/context-war and requires no sign-in. The default branch hosts our earlier Opportunity Radar. We reused its repository, branding, dashboard, chart, progress layout, React/Vite setup, Cloudflare tooling and test infrastructure. We built the placement parser, proof engine, document imports, evidence map, scenario tools, judge API and evaluation suite for Context War. Xpectrum remains separate. AI tools assisted development. Meta Muse Ember 1.1 reads scans, suggests questions and extracts ambiguous measurements. The rules engine applies corrections, determines eligibility and selects citations. All demonstration records are fictional.

## Release checks

[Deployed source 7a5a3bb](https://github.com/tutankhAman/sprout/tree/7a5a3bb1cf30d034b6b7ad98492adabb6b5636ff) · [Live commit check](https://radarix-context-war.tutankhaman.workers.dev/api/version) · [Judge walkthrough](README.md)

| Check                 | Result                                                                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Live scoring          | 60/60 perfect, 30 labeled cases plus shuffled and padded variants. The 95th percentile was 514 ms on our run.                                                                              |
| Separate 24-case set  | First run on 3ffb8a5 gave 18 correct decisions and 17 perfect proofs, averaging 82.93 points. After fixes to name matching and graduation wording, the live retest gave 24 perfect proofs. |
| Generated local cases | 1,000 perfect proofs, 500 expected flips and 1,000 consistent reversals                                                                                                                    |
| Local tests           | 335 passed                                                                                                                                                                                 |
| Browser journeys      | 66 passed locally. The parallel live run passed 65/66. One Chromium verdict wait timed out and passed on a separate run in Chromium and WebKit.                                            |

These are internal checks. The organizers’ hidden results are unknown. Model responses can vary. Use only fictional records. Review automatic transcriptions before evaluation.
