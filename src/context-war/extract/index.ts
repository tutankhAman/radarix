import type { Extracted, Packet, RecordInfo } from "../types";

import { parse } from "./attributes";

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
    const revises = revision.test(text) || amendment.test(text);
    const body = !revises
      ? text
      : text.replace(/[\w-]+/g, (token, offset) => {
          const before = text.slice(Math.max(0, offset - 60), offset);
          const explicit =
            /\b(?:id|document|record|ref|doc|supersedes?|replaces?|corrects?|amends?|revision of|correction to|amendment to|policy)[\s:#([]*$/i.test(
              before,
            );
          if (
            token !== id &&
            ids.has(token) &&
            (explicit || (/[a-z]/i.test(token) && /\d/.test(token)))
          ) {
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
