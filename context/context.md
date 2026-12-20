# Radarix · Context War

A placement officer has a policy, conflicting student records and a question. **Does this student qualify for this drive, and which five records or fewer prove it?** Radarix returns a decision and the IDs of the records that justify it. A reviewer can inspect those records, test a correction and see whether the outcome changes.

[Architecture and data flow](architecture-and-flow.md) · [Reviewer experience](ui-ux.md) · [Run the project](../README.md#reproduce-the-checks)

## What counts as a good answer

The challenge supplies a case ID, one question and 30 short fictional records. The judge submits a packet directly to the [HTTP endpoint](architecture-and-flow.md#judge-contract). The interactive workspace also accepts shorter examples, uploaded documents and batches. Both paths use the same proof rules.

| Decision            | When it applies                                                                                      | What to cite                                                                            |
| ------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `eligible`          | The student satisfies every applicable requirement.                                                  | The governing rules and enough authoritative facts to establish every pass.             |
| `ineligible`        | At least one mandatory requirement is conclusively failed.                                           | The rule and the evidence for one decisive failure. Other passing records add no proof. |
| `insufficient_info` | No failure settles the case and a necessary fact or rule is missing, pending or materially disputed. | The relevant rule and any notices or conflicting records that explain the uncertainty.  |

Each answer must preserve the case ID and cite one to five distinct IDs from the input. The dashboard calls unresolved cases **In review**. The individual decision reads **Insufficient information**.

## Work through one case

Asha asks whether she qualifies for Nexa. The [sample packet](../src/context-war/examples.ts) contains five records.

| ID  | Record                                                               | Effect                             |
| --- | -------------------------------------------------------------------- | ---------------------------------- |
| D1  | Final policy requires CGPA of at least 7.0 and zero active backlogs. | Establishes both requirements.     |
| D2  | Draft sets the cutoff at 7.5.                                        | The final policy takes precedence. |
| D3  | Official transcript gives Asha 7.2.                                  | Meets the cutoff.                  |
| D4  | A senior says the cutoff is now 8.0.                                 | A message cannot amend the policy. |
| D5  | The exam cell reports no active backlogs.                            | Satisfies the second rule.         |

**Eligible** follows from D1, D3 and D5. Change D3 to 6.9 and D1 plus D3 prove **Ineligible**. D5 drops out because clearing backlogs cannot repair a failed grade requirement. Restore 7.2 and remove D5 instead. The absence of a backlog record does not establish a zero count. The case now needs more information.

## How competing records are handled

- Scope the evidence to the student and drive in the question. An unrelated student’s transcript cannot prove a requirement.
- Prefer the applicable final policy to a draft. Apply amendments to the clauses they change and preserve unaffected clauses.
- Apply official corrections to the facts they replace. Record position alone cannot establish authority.
- Distinguish a disagreement from a decision-changing conflict. Two grades above the same minimum support the same conclusion. Equally authoritative grades on opposite sides leave the requirement unresolved.
- Look for a proven failure before asking for missing evidence. For a positive result, look for records that cover several requirements together.

### When an extra record matters

Suppose Orion sets a minimum CGPA of 8.0, with 7.5 for ECE students. Riya’s 7.8 requires branch evidence. A verified ECE record makes her eligible, a verified CSE record rules her out, and a missing branch leaves the case unresolved. At 8.2 she clears both cutoffs, so branch evidence adds nothing to this proof.

Now suppose the policy accepts **either** CGPA of 8.0 **or** a placement test score of 85. A 7.2 transcript alone cannot prove rejection. A test score of 84 establishes the second failure. A score of 85 qualifies her without the transcript. The [adversarial tests](../tests/context-war/adversarial.test.ts) check these cases in both record orders and ensure another student’s grade cannot fill a gap in a shared register.

## Try all three outcomes with documents

Open **New review → Upload files** and choose a sample. Each pairs the same [Meridian policy PDF](../src/context-war/samples/commercial/meridian-policy.pdf) with a different Word register. The two files produce 30 records through the normal import path. The cutoff is 7.50.

| Register                                                                   | Deciding facts                                                               | Expected result          | Evidence       |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------ | -------------- |
| [Nila Menon](../src/context-war/samples/commercial/meridian-register.docx) | An official correction raises 7.48 to 7.51. The remaining requirements pass. | Eligible                 | P3, R4, R5, R6 |
| [Kabir Das](../src/context-war/samples/commercial/meridian-kabir.docx)     | A correction lowers 7.54 to 7.49.                                            | Ineligible               | P3, R4         |
| [Leela Sen](../src/context-war/samples/commercial/meridian-leela.docx)     | Two equally authoritative records report 7.63 and 7.46.                      | Insufficient information | P3, R3, R4     |

Open **Evidence → Minimal proof** and inspect the trial without R4. The [commercial tests](../tests/context-war/commercial.test.ts) check the actual file readers in both orders, the inferred question, the cited IDs and the effect of removing R4. **Try 8 cases** loads a separate [JSON batch](../src/context-war/samples/commercial/meridian-batch.json) with 240 records.

## How to measure quality

The [local scorer](../tests/context-war/score.ts) gives a valid answer 40 points for the correct decision and up to 60 for evidence overlap. For each accepted proof, calculate twice the number of shared IDs divided by the sum of the two set sizes. Multiply the best ratio by 60. Verdict and evidence credit are independent. An invalid answer scores zero.

For Asha, the three correct citations earn 100 with the right decision. Returning only D1 and D3 earns 88. Returning all five earns 85. The [scoring tests](../tests/context-war/score.test.ts) pin these examples. Extra citations can hurt even when every necessary record is present.

Use **Evaluation** to compare cases that differ by one fact and inspect their reversed record order. The command-line suites also exercise padded packets and separately authored cases. These are internal checks. They do not predict a hidden judge score.

## Where human review matters

Use fictional data. The application handles English-language placement records and can misread unusual criteria, ambiguous identities, nested exceptions or competing final policies. Check names, digits and dates after transcription. Meta can assist with reading scans, proposing a question and interpreting selected measurements. The proof engine chooses the verdict and citations.

A complete positive proof that cannot fit five IDs goes to review. With no policy or draft, the fallback may cite an available record to satisfy the response shape. That citation cannot establish a rule. Obtain the governing policy before relying on the decision. For data handling and the limits on each route, see [architecture and data flow](architecture-and-flow.md).
