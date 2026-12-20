import { pending } from "./numeric";

type Status = {
  key: string;
  label: string;
  subject: RegExp;
  positive: RegExp;
  negative?: RegExp;
};

const completed =
  /\b(?:complet(?:e|ed)|completion (?:confirmed|verified)|passed|finished|successfully underwent)\b/i;
const states: Status[] = [
  {
    key: "placed",
    label: "Already placed",
    subject: /\b(?:placed|unplaced|placement status)\b/i,
    positive: /\bplaced\b/i,
    negative: /\bunplaced\b/i,
  },
  {
    key: "registration",
    label: "Drive registration",
    subject: /\b(?:registration|registered|unregistered|register for)\b/i,
    positive:
      /\b(?:registered|register for|confirmed|complete[d]?|successful)\b/i,
    negative: /\b(?:unregistered|cancelled|rejected)\b/i,
  },
  {
    key: "passport",
    label: "Valid passport",
    subject: /\bpassport\b/i,
    positive: /\b(?:valid|current|active|unexpired)\b/i,
    negative: /\b(?:expired|invalid|missing)\b/i,
  },
  {
    key: "disciplinary",
    label: "Disciplinary case",
    subject:
      /\bdisciplinary (?:cases?|actions?|proceedings?|records?|issues?|violations?|history|status)\b/i,
    positive: /\b(?:active|facing|ongoing|pending|open|has|under)\b/i,
    negative: /\b(?:clean|clear|cleared|closed|resolved|free)\b/i,
  },
  {
    key: "training",
    label: "Training completed",
    subject: /\btraining\b/i,
    positive: completed,
  },
  {
    key: "internship",
    label: "Internship completed",
    subject: /\binternships?\b(?! certificate)/i,
    positive: completed,
  },
  {
    key: "aptitude",
    label: "Aptitude test completed",
    subject: /\baptitude test\b/i,
    positive: completed,
  },
  {
    key: "offer",
    label: "Existing placement offer",
    subject: /\boffers?\b/i,
    positive: /\b(?:active|holds?|received|accepted|has|existing)\b/i,
    negative: /\b(?:rescinded|withdrawn|declined)\b/i,
  },
  {
    key: "dues",
    label: "Outstanding dues",
    subject: /\bdues\b/i,
    positive: /\b(?:outstanding|remain|pending|unpaid)\b/i,
    negative: /\b(?:clear|cleared|paid|settled)\b/i,
  },
];

// A mention alone is not a confirmation. For example, attending a training
// session does not prove completion. "Pending" can mean an active case, but
// pending verification of that case still means the fact is unknown.
export function status(piece: string, isRule: boolean) {
  const state = states.find((s) => s.subject.test(piece));
  if (!state) return;
  const { key, label, negative, positive } = state;
  const unresolved =
    (pending.test(piece) ||
      /\byet to be (?:verified|confirmed)\b/i.test(piece)) &&
    !/\b(?:pending disciplinary|disciplinary (?:action|case|proceeding) (?:is )?pending|dues (?:are )?pending|pending dues|not yet (?:placed|completed|registered))\b/i.test(
      piece,
    );
  if (unresolved && !isRule) return { key, label, value: null };
  if (
    negative?.test(piece) ||
    /\b(?:no|none|not|without|never|incomplete|failed|false|zero)\b/i.test(
      piece,
    )
  )
    return { key, label, value: "no" };
  if (
    positive.test(piece) ||
    /\b(?:yes|true)\b/i.test(piece) ||
    (isRule && /\b(?:mandatory|required|must)\b/i.test(piece))
  )
    return { key, label, value: "yes" };
  return;
}
