# Radarix · Context War submission

**Problem** — Context War

**Public source** — [Context War branch](https://github.com/tutankhAman/sprout/tree/radarix/context-war)

**Live URL** — [Radarix](https://radarix-context-war.tutankhaman.workers.dev/)

**AI usage log** — [PROMPTS.md](https://github.com/tutankhAman/sprout/blob/radarix/context-war/PROMPTS.md)

## Notes to paste into the entry

Radarix turns 30 campus records into a decision you can challenge. Open Official correction and select Evidence → Minimal proof. The corrected transcript rules Mira out. Edit T2 from 7.3 to 7.9 and rerun to see why the backlog record now matters. For a new case, download the sample PDF and DOCX from New review, upload them together and ask “Does Asha qualify for the Nexa drive?”

The public judge endpoint accepts POST /api/context-war without sign-in. Please use the radarix/context-war branch. The default branch hosts the earlier Opportunity Radar. We reused our repository, branding, dashboard, chart, progress screen, React/Vite setup, Cloudflare tooling and test infrastructure. We built the eligibility parser, evidence selection, document ingestion, review workflow, evidence graph, scenario tools and evaluation suite for Context War. The original Xpectrum workflow remains separate. AI tools assisted development. Meta helps extract ambiguous numeric facts from fictional records. Local rules validate the evidence and decide the outcome.

## Release checks

[Deployed source 9014222](https://github.com/tutankhAman/sprout/tree/90142224187bde91251801c4571784e881ac740f) · [Live commit check](https://radarix-context-war.tutankhaman.workers.dev/api/version) · [Judge walkthrough](README.md)

| Check                 | Result                                                                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Live scoring          | 60/60 perfect, 30 labeled cases plus shuffled and padded variants. The 95th percentile was 455 ms on our run.                                                                              |
| Separate 24-case set  | First run on 3ffb8a5 gave 18 correct decisions and 17 perfect proofs, averaging 82.93 points. After fixes to name matching and graduation wording, the live retest gave 24 perfect proofs. |
| Generated local cases | 1,000 perfect proofs, 500 expected flips and 1,000 consistent reversals                                                                                                                    |
| Local tests           | 259 passed                                                                                                                                                                                 |
| Browser journeys      | 30 across Chromium and WebKit, including real PDF and DOCX files                                                                                                                           |

These are internal checks. The organizers’ hidden results are unknown. Model responses can vary. Use only fictional records. Image-only scans require OCR before upload.
