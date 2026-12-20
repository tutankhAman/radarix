import { describe, expect, test } from "vitest";
import { extract } from "../../src/discovery/extract";

describe("cohort evidence", () => {
  test.each([
    "Class of 2026 or 2027",
    "2026 and 2027 graduates only",
    "Graduation years: 2026, 2027",
    "Graduating in 2026 / 2027",
    "Eligible batches: 2026 & 2027",
  ])("explicit set %s", (raw) => {
    const result = extract(raw);
    expect(result.cohorts).toEqual([2026, 2027]);
    expect(result.details.conflict).toBe(false);
  });
  test.each([
    "Founded in 2027",
    "We hire graduates. Posted 2027",
    "Open to all applicants",
    "Internship 2027",
    "No graduation year specified",
  ])("no positive inference %s", (raw) => {
    expect(extract(raw).cohorts).toBeNull();
    expect(extract(raw).details.open).toBe(false);
  });
  test.each([
    "Graduates from all graduation years are eligible",
    "Open to ALL graduation years",
    "Any graduation year accepted",
  ])("open %s", (raw) => expect(extract(raw).details.open).toBe(true));
  test.each([
    "Class of 2027 not eligible",
    "Not open to all graduation years",
    "Graduating in 2026-2028",
    "Class of 2027 preferred",
    "Class of 2027. Class of 2028.",
    "2027 graduates are not eligible",
    "Open to all graduation years except 2027",
    "Must graduate by 2027",
    "Class of 2026 or later",
  ])("unsafe inference %s", (raw) => {
    const result = extract(raw);
    expect(result.cohorts).toBeNull();
    expect(result.details.open).toBe(false);
    expect(result.details.conflict).toBe(true);
  });
  test("duplicate year clauses agree", () => {
    const result = extract("Class of 2027. CLASS OF 2027.");
    expect(result.cohorts).toEqual([2027]);
    expect(result.details.conflict).toBe(false);
  });
});

describe("employer deadlines", () => {
  test.each([
    [
      "Applications close 2027-02-01T12:30:00+05:30",
      "2027-02-01T07:00:00.000Z",
    ],
    [
      "Apply by 01 October 2026 at 5:30 PM India Standard Time",
      "2026-10-01T12:00:00.000Z",
    ],
    [
      "Application deadline: October 1st, 2027 11:59 PM UTC",
      "2027-10-01T23:59:00.000Z",
    ],
    ["Deadline: 2028-02-29 23:59Z", "2028-02-29T23:59:00.000Z"],
  ])("zoned %s", (raw, iso) => {
    const result = extract(raw);
    expect(result.deadline).toBe(iso);
    expect(result.details.closing).toBe("instant");
  });
  test.each([
    "Apply by 1 October 2016",
    "Last date to apply: October 1, 2016",
    "Applications close on 2016-10-01",
  ])("stale date %s", (raw) => {
    const result = extract(raw);
    expect(result.deadline).toBeNull();
    expect(result.details).toMatchObject({
      closing: "date",
      date: "2016-10-01",
    });
  });
  test.each([
    "Apply by sending your resume",
    "Rolling transcripts required",
    "We review transcripts on a rolling basis",
    "Start date: October 1, 2016",
    "Listing expires 2028-10-01",
    "Meet tight project deadlines",
    "Application deadline: apply by sending a CV",
  ])("not a deadline %s", (raw) =>
    expect(extract(raw).details.closing).toBe("unknown"),
  );
  test.each([
    "Applications accepted on a rolling basis",
    "Apply until filled",
    "Applications are reviewed on a rolling basis",
  ])("rolling %s", (raw) =>
    expect(extract(raw).details.closing).toBe("rolling"),
  );
  test.each([
    "Apply by 2027-02-29",
    "Apply by 11/12/2027",
    "Applications close 2027-05-01 at 12:00",
    "Deadline: 2027-10-01 18:00 IST",
    "Apply by 2027-12-20 or 2027-12-22",
    "Apply by 2027-02-01. Deadline: 2027-02-02",
    "Applications are not accepted on a rolling basis",
    "Applications accepted on a rolling basis. Apply by 2027-02-01.",
  ])("ambiguous %s", (raw) => {
    expect(extract(raw).details).toMatchObject({
      closing: "conflict",
      conflict: true,
      date: null,
    });
    expect(extract(raw).deadline).toBeNull();
  });
});

describe("restrictions and safe excerpts", () => {
  test("preserves mandatory and preferred evidence separately", () => {
    const { details, skills } = extract(
      "<p>Must be currently enrolled in a Bachelor’s degree in Computer Science.</p><p>Requires 2+ years of experience.</p><p>Must have work authorization.</p><p>Required skills: TypeScript, SQL and Python.</p><p>Master's preferred.</p>",
    );
    expect(skills).toEqual(["typescript", "sql", "python"]);
    for (const field of [
      "degree",
      "branch",
      "enrollment",
      "experience",
      "authorization",
      "skills",
    ])
      expect(details.findings).toContainEqual(
        expect.objectContaining({ field, strength: "required" }),
      );
    expect(details.findings).toContainEqual(
      expect.objectContaining({ field: "degree", strength: "preferred" }),
    );
  });
  test.each([
    "Visa sponsorship is not available",
    "No visa sponsorship",
    "Must be authorized to work in India",
  ])("authorization %s", (raw) =>
    expect(extract(raw).details.findings).toContainEqual(
      expect.objectContaining({ field: "authorization", strength: "required" }),
    ),
  );
  test("no mandatory requirements inferred from explicit waivers", () => {
    const result = extract(
      "No prior experience required. A degree is not required. Python is optional. NoSQL.",
    );
    expect(result.details.findings.some((f) => f.strength === "required")).toBe(
      false,
    );
    expect(result.skills).not.toContain("sql");
  });
  test("hostile content and contact details are never emitted", () => {
    const result = extract(
      `<script>Class of 2025</script><!-- Class of 2026 --><div hidden>Class of 2024</div><style>Class of 2028</style><p>Class of <b>2027</b>, contact test&#64;example.org or https://secret.invalid/apply</p><img src='private'>`,
    );
    expect(result.cohorts).toEqual([2027]);
    expect(JSON.stringify(result)).not.toMatch(/secret|example|private|@|<|>/);
  });
  test("missing and oversized evidence fail safely", () => {
    for (const raw of [null, {}, true, "<style>secret</style>"])
      expect(extract(raw).details.state).toBe("missing");
    const data = extract(`Class of 2027. ${"a".repeat(150000)}`);
    expect(data.details.state).toBe("truncated");
  });
  test("finding and excerpt limits", () => {
    const data = extract(
      Array.from(
        { length: 24 },
        (_, i) =>
          `Requires ${i} years of experience using Python ${"skills ".repeat(40)}.`,
      ).join(" "),
    );
    expect(data.details.state).toBe("truncated");
    expect(data.details.findings.length).toBeLessThanOrEqual(12);
    for (const f of data.details.findings) {
      expect(f.value.length).toBeLessThanOrEqual(120);
      expect(f.quote.length).toBeLessThanOrEqual(200);
    }
  });
});
test.each([
  "Class of 2027 or 28",
  "Class of 2027 onwards",
  "Class of 2027+",
  "Not limited to class of 2027",
  "We do not accept 2027 graduates",
])("ambiguous or negated class %s", (raw) => {
  const r = extract(raw);
  expect(r.cohorts).toBeNull();
  expect(r.details.conflict).toBe(true);
});
test("waiving one condition cannot clear a second mandatory condition", () => {
  const result = extract(
    "No experience required, but a degree is mandatory. Python preferred and SQL required.",
  );
  for (const field of ["degree", "skills"])
    expect(
      result.details.findings.some(
        (f) =>
          f.field === field && ["required", "unclear"].includes(f.strength),
      ),
    ).toBe(true);
});
test("knowledge unrelated to a qualified role is never awarded from a negative mention", () => {
  expect(extract("We do not use Python. No SQL needed.").skills).toEqual([]);
});
test("retains academic abbreviations and suppresses protocol-relative links", () => {
  const result = extract(
    "B.Tech in Computer Science required. Applicants must be enrolled. Required skills: Go //private.example/test.",
  );
  expect(result.details.findings.some((f) => f.field === "degree")).toBe(true);
  expect(JSON.stringify(result)).not.toContain("private");
});
test("explicit year and application deadline can share a paragraph", () => {
  const result = extract(
    "Graduates of 2026 or 2027 may apply by 2027-02-01T10:00:00Z.",
  );
  expect(result.cohorts).toEqual([2026, 2027]);
  expect(result.deadline).toBe("2027-02-01T10:00:00.000Z");
});
test.each([
  "Class of 2027 cannot apply.",
  "2027 graduates aren’t eligible.",
  "Class of 2027 excluded.",
  "We hired the class of 2027.",
])("unsafe cohort wording %s", (raw) => {
  expect(extract(raw).details.conflict).toBe(true);
});
test.each([
  ["No experience required and a degree is mandatory.", "degree"],
  ["Python required, SQL not required.", "skills"],
  ["Java required.", "skills"],
])("preserves a separate requirement in %s", (raw, field) => {
  expect(
    extract(raw).details.findings.some(
      (f) => f.field === field && ["required", "unclear"].includes(f.strength),
    ),
  ).toBe(true);
});
test.each([
  "Class of 2027",
  "Apply by 2027-03-04",
  "Degree required",
  "SQL required",
])("late evidence remains visible for %s", (phrase) => {
  const result = extract("Intro ".repeat(50) + phrase);
  expect(result.details.findings[0]?.quote).toContain(phrase);
});
test.each([
  "Class of 2027\nnot eligible",
  "Class of 2027<br>cannot apply",
  "Not eligible:<br>Class of 2027",
])("formatting cannot remove a prohibition %s", (raw) =>
  expect(extract(raw).cohorts).toBeNull(),
);
test("separate mandatory skill beside cohort", () =>
  expect(
    extract("Class of 2027 applicants must know Java").details.findings,
  ).toContainEqual(
    expect.objectContaining({ field: "skills", strength: "required" }),
  ));
test.each([
  '<p title="a > Class of 2027" data-note="private">Welcome</p>',
  '<p title="broken > Class of 2027 private',
  "<!-- Class of 2027 private",
])("attributes stay private %s", (raw) => {
  const result = extract(raw);
  expect(result.cohorts).toBeNull();
  expect(JSON.stringify(result)).not.toContain("private");
});
test.each([
  "Citizenship is not required",
  "No work permit required",
  "Contribute to services when needed",
])("no invented requirement for %s", (raw) =>
  expect(extract(raw).details.findings).toEqual([]),
);
test.each([
  "are ineligible",
  "will be excluded",
  "are not eligible",
  "may not apply",
  "are prohibited",
])("preserve cohort continuation %s", (phrase) => {
  expect(extract(`Class of 2027 applicants<br>${phrase}`).cohorts).toBeNull();
});
test("waived proficiency cannot create a skill requirement", () =>
  expect(
    extract("Proficiency in Python is not required").details.findings,
  ).toEqual([]));
test.each([
  'class="overflow-hidden"',
  'title="hidden"',
  'title="the hidden attribute"',
  'data-label="display:none"',
])("visible section %s", (attr) => {
  expect(
    extract(`<section ${attr}>Class of 2027 cannot apply</section>`).details
      .conflict,
  ).toBe(true);
});
test("a parenthetical experience waiver cannot clear a skill check", () => {
  const result = extract(
    "Required skills: proficiency in Python (no prior experience required)",
  );
  expect(result.details.findings).toContainEqual(
    expect.objectContaining({ field: "skills", strength: "unclear" }),
  );
});
