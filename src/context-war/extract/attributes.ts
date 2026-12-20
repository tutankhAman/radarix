import type { Clause, Fact } from "../types";
import { compare, numeric, pending, segments } from "./numeric";
import { status } from "./status";
import { observations } from "./timeline";

const fields = [
  {
    key: "cgpa",
    label: "CGPA",
    pattern: /\b(?:cgpa|gpa|cpi|cumulative grade point average)\b/i,
    op: ">=",
  },
  {
    key: "backlogs",
    label: "Active backlogs",
    pattern: /\b(?:backlogs?|back[- ]papers?|arrears?|atkt|backs?)\b/i,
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
  const years = text.match(/\b20\d{2}\b/g) ?? [];
  if (
    /\b(?:batch(?:es)?|cohort|graduat(?:es?|ing|ion)|class of|pass(?:ing)?[- ]?out|yop)\b/i.test(
      text,
    )
  ) {
    const year = years?.at(-1);
    if (!isRule)
      facts.push({ key: "batch", value: year ? Number(year) : null });
    else if (year) {
      if (
        years.length > 1 &&
        /\b20\d\d\s*(?:,|or|and|\/)\s*20\d\d\b/i.test(text)
      )
        clauses.push({
          key: "batch",
          label: "Graduating class",
          op: "in",
          value: years,
        });
      else
        clauses.push({
          key: "batch",
          label: "Graduating class",
          op: "=",
          value: Number(year),
        });
    }
  }
}

export function parse(text: string, isRule: boolean, amendment = false) {
  const clauses: Clause[] = [],
    facts: Fact[] = [];
  const parts = segments(text);
  for (const piece of isRule ? parts : observations(parts)) {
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
    let matched = false;
    for (const { key, label, op, pattern } of fields) {
      if (!pattern.test(piece) || (key === "percentage" && matched)) continue;
      matched = true;
      if (
        key === "backlogs" &&
        /\b(?:past|historic(?:al)?|previous|earlier|formerly|(?:backlogs?|arrears?) cleared)\b/i.test(
          piece,
        ) &&
        !/\ball (?:backlogs?|arrears?) cleared\b/i.test(piece) &&
        !/\bactive\b/i.test(piece)
      )
        continue;
      const value = numeric(
        key === "tenth" || key === "twelfth"
          ? piece.replace(pattern, " ")
          : piece,
        key,
      );
      if (isRule) {
        if (value !== null)
          clauses.push({ key, label, value, op: compare(piece, op) });
      } else facts.push({ key, value });
    }
    if (
      !matched &&
      !isRule &&
      /\b(?:results?|grades?|transcript)\b/i.test(piece) &&
      pending.test(piece)
    )
      facts.push({ key: "cgpa", value: null });
    if (matched) continue;
    const condition = status(piece, isRule);
    if (condition) {
      const { key, label, value } = condition;
      if (!isRule) facts.push({ key, value });
      else if (value !== null) clauses.push({ key, label, value, op: "=" });
    } else if (
      isRule &&
      /\b(?:must|required|mandatory|needs?|requires?|completed?|compulsory|only)\b/i.test(
        piece,
      ) &&
      !/\b(?:branches?|batch|graduation|class of|cohort|all students|drive policy only)\b/i.test(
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
