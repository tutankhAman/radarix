import type { Packet } from "../types";

function normalize(text: string) {
  return text
    .normalize("NFKC")
    .replace(/[’‘]/g, "'")
    .replace(/[–—‐‑]/g, "-")
    .replace(/'s\b/gi, "")
    .replace(/(\p{L})'(?=\p{L})/gu, "$1");
}
export function entityText(text: string) {
  return ` ${(
    normalize(text)
      .toLowerCase()
      .match(/[\p{L}\p{N}_]+(?:-[\p{L}\p{N}_]+)*/gu) ?? []
  ).join(" ")} `;
}
export type Target = {
  student: string | undefined;
  company: string | undefined;
};

const actions =
  /^(?:qualif(?:y|ies)|meet|satisfy|sit|eligible|apply|join|attend|be|still|also|now|register|participate|take|go|pass|proceed|get|allowed|permitted|clear|fit|for|under|to|in|based|according|if|is|from|with|at|on|given|does|can|will|would|should|may)$/i;
const descriptors =
  /^(?:(?:off-|on-)?campus|placement|recruit(?:ment|ing)|hiring|internship|season|selection|full-time|drive|criteria|round|job|rules?|policy|eligibility|requirements?|process|opening|vacancy|event|application|assessment|interview|role|20\d\d)$/i;
const generic =
  /^(?:this|a|student|candidate|applicant|company|drive|current|final|there|it|their|its|these|that|him|her|them)$/i;

// Identify a phrase by its role, then keep its longest contiguous match in
// the packet. Drop descriptive modifiers after a grounded company, never an
// unmatched surname or an unmatched proper-name suffix.
function resolve(tail: string, company: boolean, corpus: string[]) {
  const tokens =
    tail
      .trim()
      .replace(/^(?:the\s+)?(?:(?:student|candidate|applicant)\s+)?/i, "")
      .match(/^[\p{L}\p{N}_-]+(?:\s+[\p{L}\p{N}_-]+){0,7}/u)?.[0]
      .split(/\s+/) ?? [];
  const phrase: string[] = [];
  for (const word of tokens) {
    if (actions.test(word) || word === "-") break;
    if (company && descriptors.test(word)) break;
    phrase.push(word);
  }
  if (!phrase.length || generic.test(phrase[0] ?? "")) return;
  const value = phrase.join(" ").toLowerCase();
  if (company) {
    for (let n = phrase.length; n > 0; n--) {
      const prefix = phrase.slice(0, n).join(" ").toLowerCase();
      if (corpus.some((document) => document.includes(` ${prefix} `)))
        return prefix;
      if (/^\p{Lu}/u.test(phrase[n - 1] ?? "")) break;
    }
  }
  return value;
}
export function names(packet: Packet): Target {
  const q = normalize(packet.question);
  const corpus = packet.documents.map((d) => entityText(d.text));
  const find = (company: boolean, anchors: RegExp[]) => {
    for (const anchor of anchors) {
      for (const hit of q.matchAll(anchor)) {
        const name = resolve(
          q.slice(hit.index + hit[0].length),
          company,
          corpus,
        );
        if (name) return name;
      }
    }
  };
  const student = find(false, [
    /\b(?:student|candidate|applicant)\s*[:=-]\s*/gi,
    /\b(?:shortlist|nominate|recommend|whether)\s+/gi,
    /\b(?:does|can|is|will|would|did|should|may)\s+/gi,
    /^(?=[^,:?]{1,60}(?:\s+-|:|,|\bqualifies\b))/gi,
  ]);
  const company = find(true, [
    /\b(?:company|drive|employer|recruiter)\s*[:=-]\s*/gi,
    /\b(?:drive|round)\s+(?:(?:organized|conducted|held|hosted)\s+)?(?:of|by|at)\s+/gi,
    /\b(?:for|at|in|join|attend|under)\s+/gi,
    /\b(?:meet|satisfy)\s+/gi,
  ]);
  return { student, company };
}

// Match a complete mention. In "Noor Patel: CGPA" and "Indigo Forge
// policy", the title-cased suffix belongs to the entity, unlike "Noor:
// CGPA" or "Indigo Drive".
const heading =
  /^(?:final|draft|approved|official|amendment|notice|correction|updated|policy|academic|student|exam|has|had|no|active|branch|grade|backlogs?|attendance|batch|placed|registration|transcript|record|result|requires?|needs?|revised|signed|rules?|graduate)$/i;
export function mentions(text: string, name: string) {
  const normalized = normalize(text);
  const tokens = Array.from(
    normalized.matchAll(/[\p{L}\p{N}_]+(?:-[\p{L}\p{N}_]+)*/gu),
  );
  const parts = name.split(" ");
  return tokens.some((token, i) => {
    if (token[0].toLowerCase() !== parts[0]) return false;
    if (!parts.every((word, j) => tokens[i + j]?.[0].toLowerCase() === word))
      return false;
    const end = tokens[i + parts.length - 1];
    const after = tokens[i + parts.length];
    if (!end || !after?.[0].match(/^\p{Lu}\p{Ll}/u)) return true;
    const gap = normalized.slice(end.index + end[0].length, after.index);
    return (
      !/^[ \t]+$/.test(gap) ||
      descriptors.test(after[0]) ||
      heading.test(after[0]) ||
      actions.test(after[0])
    );
  });
}

// A register may put multiple students under one official heading. Keep
// dependent clauses with their subject, including "and no active backlogs".
export function studentRows(text: string, student?: string) {
  if (!student) return text;
  const rows = text.split(
    /(?:[;|,\n]|[.](?=\s)|\b(?:and|while|whereas)\b)\s*(?=\p{Lu}[\p{L}'’-]*(?:\s+\p{Lu}[\p{L}'’-]*){0,3}(?:['’]s|\s+has\b|\s*[:,–-])\s*(?:CGPA|GPA|CPI|attendance|branch|batch|no\b|(?:(?:\d+|one|two|three|four|five|zero|an?)\s+)?(?:active\s+)?(?:backlogs?|arrears?)))/u,
  );
  if (rows.length < 2) return text;
  const selected = rows.filter((row) => mentions(row, student));
  return selected.length ? selected.join("; ") : text;
}
