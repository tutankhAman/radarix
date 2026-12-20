import { expect, test } from "vitest";
import { extract } from "../../src/context-war/extract";

function read(...texts: string[]) {
  return extract({
    case_id: "conditions",
    question: "Does Asha qualify for Nexa?",
    documents: texts.map((text, i) => ({ id: `D${i}`, text })),
  }).records;
}

test.each([
  [
    "must have completed placement training",
    "training",
    "placement training completed",
    "placement training incomplete",
  ],
  [
    "must be registered for the drive",
    "registration",
    "registered for Nexa drive",
    "not registered for Nexa drive",
  ],
  [
    "must hold a valid passport",
    "passport",
    "has a valid passport",
    "passport expired",
  ],
  [
    "must complete the aptitude test",
    "aptitude",
    "completed the aptitude test",
    "did not complete the aptitude test",
  ],
])(
  "evaluates positive conditions for %s",
  (condition, key, positive, negative) => {
    expect(
      read(
        `Nexa final policy: Candidates ${condition}.`,
        `Official placement office, Asha: ${positive}.`,
        `Official placement office, Asha: ${negative}.`,
      ),
    ).toMatchObject([
      { kind: "final", clauses: [{ key, op: "=", value: "yes" }] },
      { kind: "official", facts: [{ key, value: "yes" }] },
      { kind: "official", facts: [{ key, value: "no" }] },
    ]);
  },
);

test.each([
  [
    "no active placement offers",
    "offer",
    "holds an active placement offer",
    "no prior offers",
  ],
  [
    "no disciplinary action",
    "disciplinary",
    "disciplinary action pending",
    "no disciplinary action",
  ],
  [
    "no outstanding dues",
    "dues",
    "outstanding dues remain",
    "all dues cleared",
  ],
])(
  "evaluates negative conditions for %s",
  (condition, key, positive, negative) => {
    expect(
      read(
        `Nexa final policy: ${condition}.`,
        `Official placement office, Asha: ${positive}.`,
        `Official placement office, Asha: ${negative}.`,
      ),
    ).toMatchObject([
      { kind: "final", clauses: [{ key, op: "=", value: "no" }] },
      { kind: "official", facts: [{ key, value: "yes" }] },
      { kind: "official", facts: [{ key, value: "no" }] },
    ]);
  },
);

test("limits branch exclusions to phrases about branches", () => {
  expect(
    read("Nexa policy (final): active backlogs not allowed. CSE, IT only."),
  ).toMatchObject([
    {
      clauses: [
        { key: "backlogs", value: 0 },
        { key: "branch", op: "in", value: ["CSE", "IT"] },
      ],
    },
  ]);
});

test("distinguishes registration records from final policies", () => {
  expect(
    read(
      "Official registration record: Asha registered for Nexa drive.",
      "Asha officially registered for the Nexa drive.",
      "Placement cell record: Asha's registration is pending.",
    ),
  ).toMatchObject([
    { kind: "official", facts: [{ key: "registration", value: "yes" }] },
    { kind: "official", facts: [{ key: "registration", value: "yes" }] },
    { kind: "official", facts: [{ key: "registration", value: null }] },
  ]);
});

test.each([
  [
    "must not already be placed",
    "placed",
    "already placed",
    "not yet placed",
    "no",
  ],
  [
    "unplaced students only",
    "placed",
    "placement status: placed",
    "unplaced",
    "no",
  ],
  [
    "must complete an internship",
    "internship",
    "internship completed",
    "internship incomplete",
    "yes",
  ],
  [
    "completed mandatory training",
    "training",
    "mandatory training completed",
    "has not completed mandatory training",
    "yes",
  ],
  [
    "no active disciplinary cases",
    "disciplinary",
    "has an active disciplinary case",
    "no active disciplinary case",
    "no",
  ],
])(
  "checks status without inferring unrelated facts for %s",
  (condition, key, positive, negative, expected) => {
    expect(
      read(
        `Nexa final policy: ${condition}.`,
        `Official placement office, Asha: ${positive}.`,
        `Official placement office, Asha: ${negative}.`,
      ),
    ).toMatchObject([
      { kind: "final", clauses: [{ key, op: "=", value: expected }] },
      { kind: "official", facts: [{ key, value: "yes" }] },
      { kind: "official", facts: [{ key, value: "no" }] },
    ]);
  },
);

test("supports common result notices and avoids guessing when a condition is unfamiliar", () => {
  expect(
    read(
      "Exam cell notice: Asha’s results are awaited.",
      "Official record for Asha: passport verification pending.",
      "Official record for Asha: internship status unknown.",
      "Official record for Asha: attended a training session.",
      "Nexa final policy: CGPA >= 7.0 and valid swimming certification required.",
    ),
  ).toMatchObject([
    { kind: "official", facts: [{ key: "cgpa", value: null }] },
    { kind: "official", facts: [{ key: "passport", value: null }] },
    { kind: "official", facts: [{ key: "internship", value: null }] },
    { kind: "official", facts: [] },
    { kind: "final", clauses: [{ key: "cgpa", value: 7 }, { key: "unknown" }] },
  ]);
});
