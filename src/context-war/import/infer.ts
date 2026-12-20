import { identify } from "../extract/scope";
import type { Packet } from "../types";

const heading =
  /^(?:the|all|any|a|an|for|to|of|students?|candidates?|applicants?|final|draft|official|approved|policy|criteria|eligibility|rules?|drive|hiring|recruitment|placement|campus|notice|exam|cell|office|register|registrar|record|transcript|attendance|result|results|pending|no|none|active|backlogs?|grade|this|new|previous|current|correct|actual|revision|valid|certificate|verified|total|zero|one|two|three|cgpa|gpa|cpi|student|name|branch|batch|corrected|correction|revised|value|minimum|maximum|academic|status|updated|only|has|have|had|is|are|was|were|must|requires?|needs?|cutoff|class|eligible|and|or|with|holds?|passes|scored|at|from|in)$/i;

function phrase(text: string) {
  const tokens =
    text
      .trim()
      .replace(/['’]s\b|['’](?=\s|$)/gi, "")
      .match(
        /^[\p{L}\p{M}][\p{L}\p{M}'’-]*(?:[ \t]+[\p{L}\p{M}][\p{L}\p{M}'’-]*){0,5}(?![\p{L}\p{M}\d])/u,
      )?.[0]
      .split(/[ \t]+/) ?? [];
  const words: string[] = [];
  for (const token of tokens) {
    if (heading.test(token)) break;
    if (!/^\p{Lu}/u.test(token) && !/^(?:del|de|van|von|da|bin)$/i.test(token))
      return;
    words.push(token);
  }
  if (words.length && words.length <= 5) return words.join(" ");
}

function student(text: string) {
  const label = text.match(
    /\b(?:student|candidate|applicant)(?:\s+name)?\s*[:=]\s*/i,
  );
  if (label) return phrase(text.slice((label.index ?? 0) + label[0].length));
  const possessive = text.match(
    /^([^:,\n]{1,70})['’]s (?:official |verified )?(?:transcript|academic record|marksheet|exam record)\b/i,
  )?.[1];
  if (possessive) return phrase(possessive);
  const header = text.match(
    /^(?:(?:official|verified|certified|academic|student|exam(?:ination)?|cell|office|registrar|university|record|result|transcript|profile|marksheet|portal|notice|department|placement|database|register|erp|correction|report|summary)\b[ \t]*)+(?:to\s+[\w.-]+\s*)?(?:(?:for|of)\b|[,:–—(-])?\s*/i,
  );
  return header ? phrase(text.slice(header[0].length)) : undefined;
}
function drive(text: string) {
  const label = text.match(/\b(?:drive|employer|company|recruiter)\s*[:=]\s*/i);
  const after = text.match(
    /\b(?:polic(?:y|ies)|rules?|criteria|drive|requirements?|guidelines?)\s*(?:\((?:final|draft)\)\s*)?(?:for|of|by)\s+(?:the\s+)?/i,
  );
  const prefix = after ?? label;
  const explicit =
    prefix && phrase(text.slice((prefix.index ?? 0) + prefix[0].length));
  if (explicit) return explicit;
  const heading = text.replace(
    /^(?:(?:official|the|company|approved|final|draft|placement|eligibility|policy|for|notice|criteria|rules?)\b[\s:(),–—-]*)+/i,
    "",
  );
  return phrase(heading);
}

function unique(names: string[]) {
  const seen = new Set<string>();
  return names.filter((name) => {
    const key = name.normalize("NFKC").toLowerCase().replace(/[’‘]/g, "'");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Suggestions are independent of the answer. Keep all credible alternatives
// in document order so conflicting student names remain visible in the picker.
export function infer(documents: Packet["documents"]): {
  students: string[];
  drives: string[];
} {
  const students: string[] = [],
    finals: string[] = [],
    drafts: string[] = [];
  let hasFinal = false;
  for (const { text: raw } of documents) {
    const text = raw.trim().slice(0, 1000);
    const kind = identify(text, { student: undefined, company: undefined });
    if (kind === "official" || kind === "correction") {
      const name = student(text);
      if (name) students.push(name);
    } else if (kind === "final" || kind === "draft") {
      if (kind === "final") hasFinal = true;
      const name = drive(text);
      if (name) (kind === "final" ? finals : drafts).push(name);
    }
  }
  return {
    students: unique(students),
    drives: unique(hasFinal ? finals : drafts),
  };
}
