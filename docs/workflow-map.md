# Workflow map

[Import the callable Radar graph](https://cloud.xpectrum.dev/import/JBw7X1CafH1JIjtneeam6Q). Its form accepts a text field named `caseId`. Paste `morning-five` without quotation marks. The import contains no team credentials. The published public version can change when a new version is shared.

```mermaid
flowchart TD
  T[09:00 Asia/Kolkata] --> S[Morning slot]
  S --> W[Protected Worker]
  W --> F[Radar form]
  J[Judge input] --> F
  F --> C[Bind case]
  C --> A[Feed A]
  A --> B[Feed B]
  B --> H[Check feeds]
  H --> Q{Any source?}
  Q -->|No| U[Unavailable result]
  Q -->|Yes| N[Normalize and merge]
  N --> E[Deadline then eligibility]
  E --> R[Review queue]
  R --> K[Score then rank eligible records]
  K --> M{Any matches?}
  M -->|Yes| D[Assemble digest]
  M -->|No| Z[Empty digest with reasons]
  U --> O[Structured result]
  D --> O
  Z --> O
  O --> V[Worker validates and archives for managed runs]
```

## Rebuild the graph

1. Run `bun run build:nodes` and `bun run test:nodes`. Match the generated artifacts to the SHA-256 entries in the [manifest](../workflows/manifest.json). The paths named decisions, empty and decisionOutage describe the callable graph. The historical probe uses separate paths.
2. Bind case resolves the two public fixture URLs, class, clock and policy from the allowed case. Changing the class keeps the five input records fixed. The two GET nodes run in sequence with independent timeouts, retry and fallback. See [feed wiring](feeds.md).
3. Check feeds separates a transport failure from a valid empty list. With one healthy feed, continue and preserve the warning. With none, return both errors and skip scoring.
4. Merge preserves source keys. Deadline and eligibility route missing evidence to review. Score and Rank only accept confirmed matches. Assemble verifies that the shortlist and omissions account for every source row. The deterministic template runs inside the output function. Empty and outage outputs have their own branches.
5. A direct Xpectrum run returns a structured object. The Worker adds the upstream run ID, request ID and archive state for managed runs. Review of B-202 stores the evidence and starts a linked decision run. The parent remains immutable.

## Scheduled entry

The team’s separate Morning automation uses Xpectrum's native daily trigger, exact 09:00 Asia/Kolkata and no catch-up. Morning slot supplies the fixed scenario, profile, policy and evaluation instant plus the daily slot. Call Radar sends an authenticated PUT to the Worker, which validates the slot and invokes the published Radar API with `caseId`. Bind case independently reconstructs the fixed context. Read result checks the response and Morning result returns the full object.

Direct nesting worked in the editor and failed twice on the actual timer. The HTTP bridge succeeded on a real timer. The scheduled canvas contains a credential and is excluded from the public import. Rebuild with a dedicated callback credential on your own deployment using the [timing, bindings and recovery notes](canvas.md#morning-archive-verification-on-20-december-2026).
