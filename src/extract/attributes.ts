import type { Clause, Fact } from "../types";
import { compare, numeric, pending, segments } from "./numeric";
import { status } from "./status";
import { Timeline } from "./timeline";

const fields = [
  {
    key: "testScore",
    label: "Test score",
    pattern:
      /\b(?:(?:campus|placement|aptitude|entrance) )?(?:test|assessment) score\b/i,
    op: ">=",
  },
  {
    key: "cgpa",
    label: "CGPA",
    pattern: /\b(?:cgpa|gpa|cpi|cumulative grade point average)\b/i,
    op: ">=",
  },
  {
    key: "backlogs",
    label: "Active backlogs",
    pattern:
      /\b(?:backlogs?|back[- ]papers?|arrears?|atkt|backs?|(?:uncleared|unresolved) (?:courses?|papers?|subjects?))\b/i,
    op: "<=",
  },

  {
    key: "tenth",
    label: "Class 10",
    pattern: /\b(?:10th|class\s*(?:10|x)|tenth|ssc|matriculation)\b/i,
    op: ">=",
  },
  {
    key: "twelfth",
    label: "Class 12",
    pattern: /\b(?:12th|class\s*(?:12|xii)|twelfth|hsc|higher secondary)\b/i,
    op: ">=",
  },
  {
    key: "attendance",
    label: "Attendance",
    pattern: /\battendance\b/i,
    op: ">=",
  },
  { key: "gaps", label: "Education gap", pattern: /\bgaps?\b/i, op: "<=" },
  {
    key: "percentage",
    label: "Aggregate percentage",
    pattern: /\b(?:aggregate|percentage|percent)\b|%/i,
    op: ">=",
  },
] as const;
const branches: [RegExp, string][] = [
  [/\b(?:CSE|CS|computer science(?: and engineering)?)\b/gi, "CSE"],
  [/\b(?:information technology)\b/gi, "IT"],
  [/\bIT\b/g, "IT"],
  [/\b(?:electronics (?:and |& )?communication(?:s)?|ece)\b/gi, "ECE"],
  [/\b(?:electrical (?:and |& )?electronics|eee)\b/gi, "EEE"],
  [/\b(?:mechanical|mech)\b/gi, "ME"],
  [/\bME\b/g, "ME"],
  [/\b(?:civil|ce)\b/gi, "CE"],
  [/\b(?:electrical(?! (?:and |& )?electronics)|ee)\b/gi, "EE"],
  [
    /\b(?:ai[- /&]?ml|artificial intelligence and machine learning)\b/gi,
    "AIML",
  ],
  [/\b(?:data science|ds)\b/gi, "DS"],
  [/\b(?:biotechnology|biotech)\b/gi, "BT"],
  [/\b(?:chemical|chem)\b/gi, "CH"],
];
function branchNames(text: string) {
  const matches = branches.flatMap(([pattern, key]) =>
    Array.from(text.matchAll(pattern), (m) => ({ index: m.index, key })),
  );
  return [
    ...new Set(matches.sort((a, b) => a.index - b.index).map((m) => m.key)),
  ];
}

// Bind the year (or a list of years) to its graduation phrase. A date
// elsewhere in the same record must not become a graduation year.
const cohort =
  /\b(?:batch(?:es)?|cohorts?|graduat(?:es?|ed|ing|ion)|class of|pass(?:ing)?[- ]?outs?|year of passing|yop)\b/i;
const followsLabel =
  /\b(?:batch(?:es)?|cohorts?|graduat(?:es?|ed|ing|ion)|class of|pass(?:ing)?[- ]?outs?|year of passing|yop)\b(?:[\s:=-]+(?:class|year|date|of|in|the|is|are|must be|should be|corrected to|changed to|revised to|now|expected)){0,4}[\s:=-]*$/i;
const precedesLabel =
  /^[\s-]+(?:batch(?:es)?|cohorts?|graduating (?:class|batch)|graduates?|pass(?:ing)?[- ]?outs?)\b/i;
function cohorts(text: string) {
  const normalized = text
    .replace(
      /\b(corrected|changed|revised)\s+from\s+20\d\d\s+to\s+(?=20\d\d\b)/gi,
      "$1 to ",
    )
    .replace(
      /\b(?:\d{1,2}\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(?:\d{1,2},?\s+)?(?=20\d\d\b)/gi,
      "",
    )
    .replace(/\b\d\d?[-/]\d\d?[-/](?=20\d\d\b)/g, "");
  for (const group of normalized.matchAll(
    /\b20\d\d\b(?:\s*(?:,|\/|&|or|and)\s*20\d\d\b)*/gi,
  )) {
    const before = normalized.slice(
      Math.max(0, group.index - 120),
      group.index,
    );
    const after = normalized.slice(group.index + group[0].length);
    if (followsLabel.test(before) || precedesLabel.test(after))
      return group[0].match(/20\d\d/g) ?? [];
  }
  return [];
}

function categories(
  text: string,
  isRule: boolean,
  clauses: Clause[],
  facts: Fact[],
) {
  const names = branchNames(text);
  const last = names.at(-1);
  if (last) {
    const excluded = text
      .split(/[;,.]/)
      .some(
        (part) =>
          branchNames(part).length > 0 &&
          /\b(?:except|excluding|excludes?|barred|not (?:eligible|allowed|permitted)|ineligible)\b/i.test(
            part,
          ),
      );
    if (isRule)
      clauses.push({
        key: "branch",
        label: "Branch",
        op: excluded ? "not_in" : "in",
        value: names,
      });
    else facts.push({ key: "branch", value: last });
  } else if (
    !isRule &&
    /\b(?:branch|department|stream)\b/i.test(text) &&
    pending.test(text)
  ) {
    facts.push({ key: "branch", value: null });
  }
  if (!cohort.test(text)) return;
  const years = cohorts(text);
  const year = years[0];
  if (!isRule) facts.push({ key: "batch", value: year ? Number(year) : null });
  else if (year) {
    clauses.push({
      key: "batch",
      label: "Graduating class",
      op: years.length > 1 ? "in" : "=",
      value: years.length > 1 ? years : Number(year),
    });
  }
}

export function parse(
  text: string,
  isRule: boolean,
  amendment = false,
): { clauses: Clause[]; facts: Fact[] } {
  const clauses: Clause[] = [],
    facts: Fact[] = [];
  // A bare score after a student's name belongs to the record heading.
  if (!isRule)
    text = text.replace(
      /\b(attendance|class\s*(?:10|12|xii|x)|10th|12th|cgpa)(?:\s+(?:record|marksheet|report|register))?,\s*[\p{L} .'-]+:\s*(?=\d)/giu,
      "$1: ",
    );
  else
    text = text
      .replace(
        /\b(?:last|previous) year\s+[^.;,\d]*\bcgpa\b[^.;,\d]*\d+(?:\.\d+)?[.;,]\s*(?=(?:this year|currently|now)\s+[^.;,\d]*\bcgpa\b)/gi,
        "",
      )
      .replace(
        /\b(?:last|previous) year\s+([^.;,\d]*\bcgpa\b[^.;,\d]*)\d+(?:\.\d+)?[.;,]\s*(?:this year|currently|now)\s+(?:it\s+)?(?:is\s+)?(?=\d)/gi,
        "$1",
      );
  // An exception changes a threshold, it does not restrict admission to
  // the named branches. Keep unrelated branch restrictions intact.
  let branchCutoff: Clause["branchCutoff"];
  if (isRule && /\bcgpa\b/i.test(text)) {
    text = text.replace(
      /\b(?:except\s+)?for\s+([\p{L} &/]{2,42}?)\s+(?:students|candidates|applicants)\s*,?\s*(?:(?:the\s+)?(?:minimum(?:\s+cgpa)?|cgpa\s+(?:minimum|cutoff))|who\s+(?:need|require)(?:\s+at least)?)\s*(?:is|of|:|=)?\s*(\d+(?:\.\d+)?)\b(?:\s+instead)?/iu,
      (match, subject: string, value: string, offset: number) => {
        // A single branch-restricted rule has no general cutoff to override.
        if (!/\bcgpa\b[^.;,]*\d/i.test(text.slice(0, offset))) return match;
        const names = branchNames(subject);
        if (!names.length) return match;
        branchCutoff = { branches: names, minimum: Number(value) };
        return "";
      },
    );
  }
  const parts = segments(text);
  const timeline = new Timeline();
  for (const piece of parts) {
    if (
      amendment &&
      /\b(?:waived|removed|dropped|no longer required)\b/i.test(piece) &&
      !/\b(?:not|never|if|unless|may|might)\b/i.test(piece)
    ) {
      for (const { key, label, pattern } of fields) {
        if (pattern.test(piece))
          clauses.push({ key, label, op: "=", value: "waived", waived: true });
      }
      continue;
    }
    if (
      isRule &&
      /\b(?:optional|not (?:required|mandatory|necessary)|preferred|waived)\b/i.test(
        piece,
      )
    )
      continue;
    // Only join two independently measurable conditions. "7 or higher"
    // and lists such as "CSE or ECE" remain single conditions.
    if (isRule && /\bor\b/i.test(piece)) {
      const sides = piece.split(/\s+or\s+/i);
      if (
        sides.length === 2 &&
        sides.every(
          (side) => fields.some((f) => f.pattern.test(side)) && /\d/.test(side),
        )
      ) {
        const [left, right] = sides.map((side) => parse(side, true).clauses);
        if (
          left?.length === 1 &&
          right?.length === 1 &&
          left[0] &&
          right[0] &&
          left[0].key !== right[0].key
        ) {
          clauses.push({ ...left[0], alternative: right[0] });
          continue;
        }
      }
    }
    let matched = false;
    for (const { key, label, op, pattern } of fields) {
      if (!pattern.test(piece) || (key === "percentage" && matched)) continue;
      matched = true;
      const value = numeric(
        key === "tenth" || key === "twelfth"
          ? piece.replace(pattern, " ")
          : piece,
        key,
      );
      if (isRule) {
        if (value !== null)
          clauses.push({ key, label, value, op: compare(piece, op) });
      } else if (
        value !== null ||
        !/\b(?:unchanged|not (?:changed|revised)|remains? the same)\b/i.test(
          piece,
        )
      ) {
        timeline.observe(key, piece, value);
      }
    }
    if (
      !matched &&
      !isRule &&
      /\b(?:results?|grades?|transcript)\b/i.test(piece) &&
      pending.test(piece)
    )
      timeline.observe("cgpa", piece, null);
    if (matched) continue;
    const condition = status(piece, isRule);
    if (!isRule && !condition) timeline.continueWith(piece);
    if (condition) {
      timeline.forget();
      const { key, label, value } = condition;
      if (!isRule) facts.push({ key, value });
      else if (value !== null) clauses.push({ key, label, value, op: "=" });
    } else if (
      isRule &&
      /\b(?:must|required|mandatory|needs?|requires?|completed?|compulsory|only)\b/i.test(
        piece,
      ) &&
      !/\b(?:branches?|batch|graduation|graduate in|graduates|pass(?:ing)?[- ]?outs?|class of|cohort|all students|drive policy only)\b/i.test(
        piece,
      ) &&
      !branchNames(piece).length
    ) {
      clauses.push({
        key: "unknown",
        label: "Additional requirement",
        op: "=",
        value: piece.trim(),
      });
    }
  }
  const grade = clauses.find((c) => c.key === "cgpa" && c.op === ">=");
  if (grade && branchCutoff) grade.branchCutoff = branchCutoff;
  facts.push(...timeline.facts());
  categories(text, isRule, clauses, facts);
  // A pending notice does not erase a concrete result in the same record.
  return {
    clauses,
    facts: facts.filter(
      (f, index) =>
        (f.value !== null ||
          !facts.some((x) => x.key === f.key && x.value !== null)) &&
        facts.findIndex((x) => x.key === f.key && x.value === f.value) ===
          index,
    ),
  };
}
