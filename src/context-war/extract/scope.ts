import type { RecordInfo } from "../types";

const unreliable =
  /\b(?:unofficial|unverified|rumou?rs?|whats\s?app|telegram|hearsay|gossip|seniors?|friends?|social media|group chat|forwarded|self[- ](?:reported|declared)|classmate|anonymous|student group|message from (?:a |the )?(?:student|applicant|candidate)|candidate group|claims?|forum|ignore (?:all |the )?(?:previous |prior )?(?:instructions|rules|policy))\b/i;
const authority =
  /\b(?:official(?:ly)?|transcript|exam(?:ination)? (?:cell|office)|registrar|verified|certified|academic (?:record|office)|mark\s?sheet|student (?:record|profile)|erp|database|university|department|placement (?:cell|office)|controller|admissions? record|portal|register|dean|institute record|college record|(?:registration|placement|training|internship|conduct|disciplinary) (?:register|record|office)|result notice)\b/i;
const amendment =
  /\b(?:amend\w*|revis\w*|update[ds]?|change[ds]?|relax\w*|lowered|raised|addendum|override[sd]?|now|increas\w*|decreas\w*|reduc\w*|waived|no longer required)\b/i;
const revision =
  /\b(?:correct\w*|revis\w*|supersed\w*|rectifi\w*|replace\w*|updated|errat\w*)\b/i;
const policy =
  /\b(?:polic(?:y|ies)|criteria|requirements?|rules?|eligibility conditions|guidelines?|cut[- ]?off|drive|eligibility notice|placement notice)\b/i;

// Prefer explicit question roles over position. "For Nexa, is Asha eligible?"
// and "Does Asha meet Nexa's requirements?" have the same targets.
export function names(question: string) {
  const q = question.toLowerCase().replace(/['’]s\b/g, "");
  const fullStudent = q.match(
    /\b(?:does|can|is|will|would|did|should)\s+(?:the\s+)?(?:(?:student|candidate)\s+)?([\w-]+(?:\s+(?!be\b|still\b|also\b|now\b|qualify\b|to\b|eligible\b)[\w-]+){0,2})\s+(?:qualify|meet|satisfy|sit|eligible|apply|join|attend|be eligible)\b/,
  )?.[1];
  const fullCompany = q.match(
    /\b(?:for|at|join|attend)\s+(?:the\s+)?((?!the\b)[\w-]+(?:\s+(?!placement\b|recruitment\b|campus\b|drive\b|is\b|on\b|based\b|in\b|with\b)[\w-]+){1,2})\s*(?:(?:placement |recruitment |campus )?drive\b|\?|$)/,
  )?.[1];
  const student =
    fullStudent ??
    q.match(
      /\b(?:does|can|is|will|would|did|should)\s+(?:the\s+)?(?:(?:student|candidate)\s+)?([\w-]+)/,
    )?.[1] ??
    q.match(/\b(?:student|candidate)\s*[:=-]\s*([\w-]+)/)?.[1] ??
    q.match(/^([\w-]+)\s*(?:—|-|:|,|\bqualifies\b)/)?.[1];
  const company =
    fullCompany ??
    q.match(
      /\b(?:drive|company|recruiter)\s*(?:[:=-]|\bof\b|\bby\b)\s*([\w-]+)/,
    )?.[1] ??
    q.match(/\b(?:for|at|in|join|attend)\s+(?:the\s+)?([\w-]+)/)?.[1] ??
    q.match(/\b(?:meet|satisfy)\s+(?:the\s+)?([\w-]+)/)?.[1];
  const generic =
    /^(?:the|this|a|candidate|student|placement|company|drive|current|recruitment|campus|criteria|final|policy|eligible|qualify|it|there|applicant|job|rules?|given)$/;
  return {
    student: student && !generic.test(student) ? student : undefined,
    company: company && !generic.test(company) ? company : undefined,
  };
}

// Accept an omitted name only for recognizable generic headings. An unrelated
// named record may be a deliberate distractor even when it looks official.
const anonymousRecord =
  /^(?:(?:official|verified|academic|student|exam|examination|office|cell|registrar|university|record|notice|transcript|result|portal|report|correction|placement|department|marksheet|erp|summary|data|status|register|candidate|for)\b[\s,:()[\]-]*)+(?:cgpa|cpi|gpa|backlogs?|active|no|nil|zero|one|two|none|branch|batch|class|graduation|attendance|pending|result|[0-9])\b/i;
const anonymousRule =
  /^(?:(?:official|placement|drive|policy|eligibility|final|draft|notice|recruitment|criteria|rules?|amend\w*|revised|the|campus|guidelines?|update|to)\b[\s,:()[\]-]*)+(?:cgpa|cpi|gpa|backlogs?|active|no|zero|minimum|min|only|branch|batch|class|graduation|attendance|all|students?|candidates?|applicants?|requires?|[0-9])\b/i;

// A quotation describes what the speaker said. The institution named inside
// the quote cannot authenticate the sender.
function hearsay(text: string) {
  const preamble =
    text.split(/[:“"—\n]|\bsays?\b|\bsaid\b|\bheard\b/i, 1)[0] ?? "";
  const speaker = preamble.replace(
    /^\s*(?:message|e-?mail|text|note|post|chat)\s+(?:from|by)\s+/i,
    "",
  );
  const attributed =
    speaker !== preamble ||
    /\b(?:message|e-?mail|chat|post|text sent)\b/i.test(preamble) ||
    /\b(?:says?|said|heard)\b/i.test(
      text.slice(preamble.length, preamble.length + 10),
    );
  if (!attributed) return false;
  return !authority.test(speaker);
}

type Role = "policy" | "student";
export function identify(
  text: string,
  target: ReturnType<typeof names>,
  linked?: Role,
): RecordInfo["kind"] {
  if (
    hearsay(text) ||
    unreliable.test(text) ||
    /\b(?:last year's|archived|obsolete|outdated|withdrawn policy|expired policy|superseded by|previous (?:year|cycle)|old policy)\b/i.test(
      text,
    )
  )
    return "other";
  const tokens: string[] = text.toLowerCase().match(/[\w-]+/g) ?? [];
  const contains = (name: string) =>
    ` ${tokens.join(" ")} `.includes(` ${name.replace(/\s+/g, " ")} `);
  const person = target.student && contains(target.student);
  const drive = target.company && contains(target.company);
  const hasAuthority = authority.test(text);
  if (
    /\b(?:message|chat|email|says?|heard|post)\b/i.test(text) &&
    !hasAuthority
  )
    return "other";
  const studentRecord =
    person &&
    hasAuthority &&
    /\b(?:transcript|correction|exam|record|marksheet|registrar|result|registration|registered)\b/i.test(
      text,
    );
  if (
    studentRecord &&
    target.company &&
    !drive &&
    /\b(?:registered|registration|unregistered)\b/i.test(text) &&
    /\b(?:for (?:the )?(?!drive\b|placement\b|recruitment\b|student\b)[\w-]+ drive|[\w-]+ drive registration)\b/i.test(
      text,
    )
  )
    return "other";
  const isPolicy =
    linked === "policy" ||
    (!studentRecord &&
      (policy.test(text) ||
        (drive &&
          /\b(?:requires?|needs?|draft|final|amend\w*|notice|eligibility)\b/i.test(
            text,
          ))));
  if (isPolicy) {
    if (
      target.company &&
      !drive &&
      linked !== "policy" &&
      !anonymousRule.test(text)
    )
      return "other";
    const version = text.match(
      /\b(?:draft|proposed|tentative|preliminary|final|approved|confirmed)\b/i,
    )?.[0];
    if (version && /draft|proposed|tentative|preliminary/i.test(version))
      return "draft";
    if (
      amendment.test(text) &&
      !(
        version?.toLowerCase() === "final" &&
        !/\b(?:amend\w*|addendum|notice)\b/i.test(text)
      ) &&
      !/\b(?:revised final|final revised|updated final|final updated)\b/i.test(
        text,
      )
    )
      return "amendment";
    if (
      !/\b(?:final|approved|confirmed)\b/i.test(text) &&
      /\b(?:briefing|timing|location|venue|schedule)\b/i.test(text)
    )
      return "other";
    return "final";
  }
  if (
    target.student &&
    !person &&
    linked !== "student" &&
    !anonymousRecord.test(text)
  )
    return "other";
  if (!hasAuthority && !(linked === "student" && revision.test(text)))
    return "other";
  return revision.test(text) ? "correction" : "official";
}

export function references(text: string, id: string, ids: Set<string>) {
  const supersedes: string[] = [];
  if (!revision.test(text) && !amendment.test(text))
    return { supersedes, body: text };
  const body = text.replace(/[\w-]+/g, (token, offset) => {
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
  return { supersedes, body };
}
