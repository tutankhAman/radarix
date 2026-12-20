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
