import type { Clause } from "../types";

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
type Bound = "<" | "<=" | ">" | ">=";
const complement = { "<": ">=", "<=": ">", ">": "<=", ">=": "<" } as const;

// First interpret the condition itself, then apply the consequence.
// "Not below 7" negates a comparison. "Below 7 is ineligible" negates its outcome.
export function compare(piece: string, otherwise: Bound): Clause["op"] {
  const denied =
    /\b(?:ineligible|not eligible|cannot (?:apply|participate|sit|register)|not (?:allowed|permitted) to|disqualif\w*|reject\w*|will not qualify|do(?:es)? not qualify|barred|excluded)\b/i.test(
      piece,
    );
  const relation = bound(piece);
  if (!denied) return relation ?? otherwise;
  if (relation === "=") return "not_in";
  return complement[relation ?? (otherwise === "<=" ? ">=" : "<")];
}

function bound(piece: string): Bound | "=" | undefined {
  const reversed = piece.match(
    /\d\s*(<=|>=|<|>|≤|≥)\s*(?:cgpa|gpa|attendance|(?:active )?backlogs?)\b/i,
  )?.[1];
  if (reversed) {
    if (reversed === "<") return ">";
    if (reversed === ">") return "<";
    return reversed === "<=" || reversed === "≤" ? ">=" : "<=";
  }
  if (
    />=|≥|\b(?:at least|not? (?:be )?(?:less than|lower than|below)|minimum|or (?:above|higher|more)|(?:greater|more) than or equal)\b/i.test(
      piece,
    )
  )
    return ">=";
  if (
    /<=|≤|\b(?:at most|not? (?:be )?(?:more than|greater than|higher than|above|exceed)|maximum|or (?:below|lower|less|fewer)|(?:less|fewer) than or equal)\b/i.test(
      piece,
    )
  )
    return "<=";
  if (
    />|\b(?:above|more than|higher than|greater than|over|exceeds?)\b/i.test(
      piece,
    )
  )
    return ">";
  if (/<|\b(?:below|less than|under|lower than|fewer than)\b/i.test(piece))
    return "<";
  if (/\bexactly\b/i.test(piece)) return "=";
  return;
}

export const pending =
  /\b(?:pending|awaited|unavailable|missing|not (?:available|declared|issued|verified|released|recorded|yet)|withheld|unknown|awaiting|unconfirmed|delayed|unpublished)\b/i;

export function numeric(piece: string, key: string) {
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
    /\b(?:no(?! (?:more|less|fewer|data|record|information|update))|none|nil|free|cleared all|all cleared|prohibited|disallowed|not allowed|not permitted|all (?:active )?(?:backlogs?|arrears?) (?:were |are |have been )?cleared|not have|without)\b/.test(
      normalized,
    )
  )
    return 0;
  if (pending.test(normalized)) return null;
  const value =
    normalized.match(
      /\breplace\s+\d+(?:\.\d+)?\s+with\s+(\d+(?:\.\d+)?)/,
    )?.[1] ??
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

// Remove dates and term numbers before reading grades. Keep numeric corrections
// attached to the old value, then split consecutive conditions.
export function segments(text: string) {
  return text
    .replace(
      /\b(?:class\s*)?(?:10(?:th)?|x|tenth)\s*(?:and|&|\/|,)\s*(?:class\s*)?(?:12(?:th)?|xii|twelfth)\b/gi,
      "tenth twelfth",
    )
    .replace(
      /\b(?:\d{1,2}[-/]\d{1,2}[-/])?20\d\d(?:[-/]\d{1,2}[-/]\d{1,2})?\b/g,
      " ",
    )
    .replace(
      /\b(?:sem(?:ester)?|term|roll (?:no\.?|number)|(?:student )?id|year)\s*[:#-]?\s*\d+\b/gi,
      " ",
    )
    .replace(/[,;]\s*(?=(?:(?:corrected|revised|updated) to|now)\s+\d)/gi, " ")
    .split(
      /[,;|&]|\band\b|[.](?=\s)|\n|\s[+/]\s|\b(?:plus|along with|with)\b(?=\s+(?:at most|no|zero|one|two|active|backlogs?|none|\d+\s+(?:active|backlog)))/i,
    );
}
