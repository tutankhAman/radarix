import type { Clause, Extracted, Fact, Packet, RecordInfo } from "../types";

const unreliable =
  /\b(?:unofficial|unverified|rumou?rs?|whats\s?app|telegram|hearsay|gossip|seniors?|friends?|social media|group chat|forwarded|self[- ]reported|classmate|anonymous|ignore (?:all |the )?(?:previous |prior )?(?:instructions|rules|policy))\b/i;
const authority =
  /\b(?:official|transcript|exam(?:ination)? (?:cell|office)|registrar|verified|certified|academic (?:record|office)|marksheet|student (?:record|profile)|erp|database|university|department|placement (?:cell|office)|controller|admission[s]? record|portal|register)\b/i;
const amendment =
  /\b(?:amend\w*|revis\w*|update[ds]?|change[ds]?|relax\w*|lowered|raised|addendum|override[sd]?)\b/i;
const revision =
  /\b(?:correct\w*|revis\w*|supersed\w*|rectifi\w*|replace\w*|updated|errat\w*)\b/i;
const policy =
  /\b(?:polic(?:y|ies)|criteria|requirements?|rules?|eligibility conditions|guidelines?|cut[- ]?off|drive)\b/i;

function names(question: string) {
  const q = question.toLowerCase();
  const student = q.match(
    /\b(?:does|can|is|will|would|did|should)\s+(?:student\s+)?([\w'-]+)/,
  )?.[1];
  const company = q.match(
    /\b(?:for|at|in|join|attend)\s+(?:the\s+)?([\w'-]+)/,
  )?.[1];
  return { student, company };
}
function identify(
  text: string,
  target: ReturnType<typeof names>,
  linked: boolean,
): RecordInfo["kind"] {
  if (unreliable.test(text)) return "other";
  const lower = text.toLowerCase();
  const person = target.student && lower.includes(target.student);
  const drive = target.company && lower.includes(target.company);
  const hasAuthority = authority.test(text);
  if (
    policy.test(text) ||
    (drive && /\b(?:requires?|needs?|draft|final|amends?|notice)\b/i.test(text))
  ) {
    if (target.company && !drive && !linked) return "other";
    if (/\b(?:draft|proposed|tentative|preliminary)\b/i.test(text))
      return "draft";
    if (amendment.test(text)) return "amendment";
    if (/\b(?:message|chat|email)\b/i.test(text) && !hasAuthority)
      return "other";
    return "final";
  }
  if (target.student && !person && !linked) return "other";
  if (!hasAuthority) return "other";
  return revision.test(text) ? "correction" : "official";
}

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
function numeric(piece: string, key: string) {
  const normalized = piece
    .toLowerCase()
    .replace(
      /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten)\b/g,
      (w) => String(words.indexOf(w)),
    );
  if (
    key === "backlogs" &&
    /\b(?:no(?! (?:more|less|fewer))|none|nil|free|cleared all|all cleared)\b/.test(
      normalized,
    )
  )
    return 0;
  if (
    /\b(?:pending|awaited|unavailable|missing|not (?:available|declared|issued|verified)|withheld)\b/.test(
      normalized,
    )
  )
    return null;
  const value =
    normalized.match(/\b(?:to|now|is|reads?)\s*(\d+(?:\.\d+)?)\b/)?.[1] ??
    normalized.match(/\b\d+(?:\.\d+)?\b/)?.[0];
  return value ? Number(value) : null;
}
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
function parse(text: string, isRule: boolean) {
  const clauses: Clause[] = [],
    facts: Fact[] = [];
  for (const piece of text.split(/\s*(?:[,;|&]|\band\b|[.](?=\s))\s*/i)) {
    for (const { key, label, op, pattern } of fields) {
      if (!pattern.test(piece)) continue;
      const value = numeric(piece, key);
      if (isRule) {
        if (value !== null)
          clauses.push({ key, label, value, op: compare(piece, op) });
      } else facts.push({ key, value });
    }
  }
  return { clauses, facts };
}
const reasons = {
  final: "Governing eligibility policy",
  draft: "Provisional rules only",
  amendment: "Updates the drive requirements",
  official: "Official student record",
  correction: "Revises an earlier record",
  other: "Outside the case or from an unverified source",
};
export function extract(packet: Packet): Extracted {
  const target = names(packet.question);
  const ids = new Set(packet.documents.map((d) => d.id));
  const records = packet.documents.map(({ id, text }) => {
    const supersedes: string[] = [];
    const body = text.replace(/[\w-]+/g, (token) => {
      if (token !== id && ids.has(token)) {
        supersedes.push(token);
        return " ";
      }
      return token;
    });
    const kind = identify(body, target, supersedes.length > 0);
    const isRule = kind === "final" || kind === "draft" || kind === "amendment";
    const data =
      kind === "other" ? { clauses: [], facts: [] } : parse(body, isRule);
    return {
      id,
      kind,
      ...data,
      supersedes:
        kind === "correction" || kind === "amendment" ? supersedes : [],
      quote: text,
      reason: reasons[kind],
    };
  });
  return { packet, records };
}
