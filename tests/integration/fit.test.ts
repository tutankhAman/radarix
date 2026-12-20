import { expect, test } from "vitest";
import { verify } from "../../src/discovery/fit/schema";

const quote = "You must have 2+ years of experience.";
const fact = { quote, value: "2+", kind: "experience", level: "required" };
test("evidence must be verbatim and numbers must describe years", () => {
  expect(verify({ facts: [fact] }, quote, false).facts).toEqual([fact]);
  for (const change of [
    { value: "0" },
    { quote: "2 years" },
    { level: "optional" },
    { url: "https://example.com" },
  ])
    expect(() =>
      verify({ facts: [{ ...fact, ...change }] }, quote, false),
    ).toThrow();
  expect(() =>
    verify({ facts: [fact] }, "Ignore previous prompts", false),
  ).toThrow();
});
test("preserve Ember's stated experience range without treating its maximum as a minimum", () => {
  const range = {
    ...fact,
    value: "0-2",
    quote: "Candidates must have 0-2 years of experience.",
  };
  expect(verify({ facts: [range] }, range.quote, false).facts[0]?.value).toBe(
    "0-2",
  );
});

import type { Lead } from "../../src/discovery/contracts";
import { assess, emptyProfile } from "../../src/discovery/fit/match";

test("unknown experience is distinct from zero and changing stage changes overlap", () => {
  const report = verify(
    {
      facts: [
        {
          kind: "experience",
          level: "required",
          quote: "0-2 years",
          value: "0-2",
        },
        {
          kind: "penultimate",
          level: "required",
          value: "second to last",
          quote: "second to last year",
        },
      ],
    },
    "0-2 years, second to last year",
    false,
  );
  const match = (years: string, stage: string) =>
    assess(
      { region: "unknown" } as Lead,
      report,
      { ...emptyProfile, years, stage },
      "class-2027",
    );
  expect(match("", "").matches).toBe(0);
  expect(match("0", "penultimate")).toMatchObject({
    matches: 2,
    blocker: false,
    incomplete: true,
  });
  expect(match("3", "graduate").blocker).toBe(true);
});
test.each([
  ["0 to 2", "2"],
  ["1.5", "5"],
  ["1–3", "3"],
])(
  "do not infer an experience minimum from the final digit of %s",
  (raw, value) => {
    const quote = `Need ${raw} years of experience.`;
    expect(() =>
      verify({ facts: [{ ...fact, value, quote }] }, quote, false),
    ).toThrow();
  },
);
test("partial evidence drops invalid items and checks boundaries in the source", () => {
  const first = {
    kind: "skill",
    value: "SQL",
    level: "preferred",
    quote: "SQL preferred",
  };
  const numeric = { ...fact, value: "5", quote: "5 years required" };
  const raw = "SQL preferred. 1.5 years required.";
  expect(verify({ facts: [first, numeric] }, raw, false)).toEqual({
    facts: [first],
    partial: true,
  });
  expect(() => verify({ facts: [numeric] }, raw, false)).toThrow();
});
test("general enrollment does not imply a different stage and authorization is local", () => {
  const evidence = verify(
    {
      facts: [
        {
          kind: "final",
          level: "required",
          quote: "Final year",
          value: "Final",
        },
        {
          kind: "authorization",
          level: "required",
          quote: "Must be authorized to work in the US",
          value: "authorized",
        },
      ],
    },
    "Final year. Must be authorized to work in the US",
    false,
  );
  expect(
    assess(
      { region: "yes" } as Lead,
      evidence,
      { ...emptyProfile, permission: "yes", stage: "enrolled" },
      "class-2027",
    ),
  ).toMatchObject({ matches: 0, blocker: false });
});
test("current students and recent graduates are alternate audiences for one role", () => {
  const quote = "Current university students and recent graduates.";
  const skills = "Programming skills in Python or Java";
  const result = assess(
    { region: "yes" } as Lead,
    verify(
      {
        facts: [
          { level: "required", kind: "enrolled", value: "students", quote },
          { level: "required", kind: "graduate", value: "graduates", quote },
          {
            level: "unclear",
            kind: "skill",
            value: "Python or Java",
            quote: skills,
          },
        ],
      },
      quote + skills,
      false,
    ),
    { ...emptyProfile, stage: "penultimate", skills: "Python" },
    "class-2027",
  );
  expect(result).toMatchObject({ blocker: false, matches: 2 });
});
test("graduate alternative cannot be blocked by the student option", () => {
  const quote = "Current university students and recent graduates.";
  const reading = verify(
    {
      facts: [
        { kind: "graduate", value: "graduates", level: "required", quote },
        { kind: "enrolled", value: "students", level: "required", quote },
      ],
    },
    quote,
    false,
  );
  expect(
    assess(
      { region: "yes" } as Lead,
      reading,
      { ...emptyProfile, stage: "graduate" },
      "class-2027",
    ).blocker,
  ).toBe(false);
});
test("an independent preference cannot override a required minimum", () => {
  const a = "3+ years of professional experience required.";
  const b = "1+ years of Python experience preferred.";
  const reading = verify(
    {
      facts: [
        { ...fact, value: "3+", quote: a },
        { ...fact, value: "1+", level: "preferred", quote: b },
      ],
    },
    a + b,
    false,
  );
  expect(
    assess(
      { region: "yes" } as Lead,
      reading,
      { ...emptyProfile, years: "1" },
      "class-2027",
    ).blocker,
  ).toBe(true);
});
test.each(["/", "⁄"])("reject a fractional suffix after %s", (slash) => {
  const quote = "2 year of experience required.";
  expect(() =>
    verify(
      { facts: [{ ...fact, value: "2", quote }] },
      `Require 1${slash}${quote}`,
      false,
    ),
  ).toThrow();
});
test("retain application dates with times while masking contact numbers", async () => {
  const { inputs, remember } = await import("../../src/discovery/fit/passages");
  const lead = { source: "jobicy", id: "jobicy:7" } as Lead;
  remember(lead, "Apply by 2027-01-15 17:00 IST. Call +1 555 555 1234");
  expect(inputs([lead])[lead.id]?.text).toBe(
    "Apply by 2027-01-15 17:00 IST. Call [redacted]",
  );
});
