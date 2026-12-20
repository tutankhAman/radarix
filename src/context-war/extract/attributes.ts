import type { Clause, Fact } from "../types";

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
const words = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];
function compare(piece: string, otherwise: Clause["op"]): Clause["op"] {
  if (/>=|≥|\bat least\b|\bnot? (?:less than|below)\b|\bminimum\b/i.test(piece))
    return ">=";
  if (/<=|≤|\bat most\b|\bnot? more than\b|\bmaximum\b/i.test(piece))
    return "<=";
  if (/>|\b(?:above|more than|greater than|exceeds?)\b/i.test(piece))
    return ">";
  if (/<|\b(?:below|less than|under|fewer than)\b/i.test(piece)) return "<";
  if (/\bexactly\b/i.test(piece)) return "=";
  return otherwise;
}

const pending =
  /\b(?:pending|awaited|unavailable|missing|not (?:available|declared|issued|verified|released|recorded|yet)|withheld|unknown|awaiting|unconfirmed|delayed|unpublished)\b/i;

function numeric(piece: string, key: string) {
  const normalized = piece
    .toLowerCase()
    .replace(/\bpending (?=(?:active )?(?:backlogs?|arrears?))/g, "active ")
    .replace(
      /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten)\b/g,
      (w) => String(words.indexOf(w)),
    );
  const count = key === "backlogs" || key === "gaps";
  if (
    count &&
    /\b(?:no(?! (?:more|less|fewer|data|record|information|update))|none|nil|free|cleared all|all cleared|not allowed|not permitted|not have|without)\b/.test(
      normalized,
    )
  )
    return 0;
  if (pending.test(normalized)) return null;
  const value =
    normalized.match(/\b(?:to|now|is|reads?)\s*(\d+(?:\.\d+)?)\b/)?.[1] ??
    normalized.match(/\b\d+(?:\.\d+)?\b/)?.[0];
  if (value) return Number(value);
  if (
    count &&
    /\b(?:an? (?:active |current )?(?:backlog|arrear|gap)|yes|active backlog exists)\b/.test(
      normalized,
    )
  )
    return 1;
  return null;
}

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
    const excluded =
      /\b(?:except|excluding|excludes?|barred|not (?:eligible|allowed|permitted)|ineligible)\b/i.test(
        text,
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

export function parse(text: string, isRule: boolean) {
  const clauses: Clause[] = [],
    facts: Fact[] = [];
  const normalized = text
    .replace(
      /\b(?:class\s*)?(?:10(?:th)?|x|tenth)\s*(?:and|&|\/|,)\s*(?:class\s*)?(?:12(?:th)?|xii|twelfth)\b/gi,
      "tenth twelfth",
    )
    .replace(/\b20\d\d\b/g, " ");
  for (const piece of normalized.split(/[,;|&]|\band\b|[.](?=\s)|\n/i)) {
    let matched = false;
    for (const { key, label, op, pattern } of fields) {
      if (!pattern.test(piece) || (key === "percentage" && matched)) continue;
      matched = true;
      if (
        key === "backlogs" &&
        /\b(?:past|historic(?:al)?|previous|earlier|formerly)\b/i.test(piece) &&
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
    if (
      !matched &&
      isRule &&
      /\b(?:internship|certificate|projects?|bond|experience|disciplinary|passport|placement test)\b/i.test(
        piece,
      ) &&
      /\b(?:must|required|mandatory|needs?|requires?|valid|completed?)\b/i.test(
        piece,
      )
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
  return { clauses, facts };
}
