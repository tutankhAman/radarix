import type { DescriptionEvidence, Extraction, Field } from "../evidence";
import { anchor, closing } from "./closing";
import { visible } from "./text";

const preference =
  /\b(prefer(?:red|able|ence)?|ideally|nice to have|a plus|optional|bonus|desirable)\b/i;
const mandatory =
  /\b(must|requir(?:e[sd]?|ed|ements?)|mandatory|minimum|essential|need(?:ed)?|only)\b/i;
const proficiency = /\b(?:required skills|proficiency in|proficient in)\b/i;
function graduation(sentence: string) {
  const line = sentence.replace(/\bapply (?:by|before|until) .+$/i, "").trim();

  const open = /\b(?:all|any) graduation years?\b/i.test(line);
  const terms =
    /\b(?:class(?:es)? of|cohorts?|batch(?:es)?|graduat(?:e[sd]?|ing|ion)|pass[ -]?outs?)\b/i;
  if (!terms.test(line)) return null;
  const years = line.match(/\b20\d{2}\b/g);
  if (!years && !open) return null;
  if (
    /n[’\x27]t\b|\b(cannot|never|excluded?|prohibited|barred|disqualified|disallowed|unable|hired|previously|alumni|not|except|excluding|before|after|later|earlier|until|through|between|by|from \d{4} to|ineligible|no|outside|onwards?|above|below|beyond|unless|prior|newer|older)\b|\d\s*[-–+]\s*\d|\d\s*\+|20\d{2}\s*(?:or|and|,|\/)\s*\d{2}\b/i.test(
      line,
    ) ||
    preference.test(line)
  )
    return "conflict";
  if (open) return years ? "conflict" : "open";
  const list =
    /(?:\b(?:class(?:es)? of|batch(?:es)?(?: of)?|cohorts?(?: of)?|graduat(?:ing|es?|ion)(?: (?:of|in|years?))?|years? of graduation)[: ]+)((?:20\d{2}\b)(?:\s*(?:, ?(?:and |or )?|\/ ?|& ?|and |or )20\d{2}\b)*)/i.exec(
      line,
    )?.[1] ??
    /\b(20\d{2}(?:\s*(?:, ?(?:and |or )?|\/ ?|& ?|and |or )20\d{2})*) (?:graduates?|batch|cohort|pass[ -]?outs?)\b/i.exec(
      line,
    )?.[1];
  const values = list?.match(/20\d{2}/g);
  return values && values.length === years?.length
    ? [...new Set(values.map(Number))].sort().join(", ")
    : "conflict";
}

const rules: [Field, RegExp][] = [
  [
    "degree",
    /\b(?:degree|bachelor|master['’]?s|Ph\.?D|[bm]\.? ?(?:tech|sc|eng|ca|ba)|undergraduate|postgraduate)\b/i,
  ],
  [
    "branch",
    /\b(?:computer science|data science|information technology|(?:computer|software|mechanical|electrical|civil|electronics) engineering|CSE|ECE|branches?|majors?)\b/i,
  ],
  [
    "enrollment",
    /\b(?:enrol(?:l?ed|l?ment)|pursuing|current(?:ly)? (?:a )?student|final[ -]year|returning to school|student status)\b/i,
  ],
  [
    "experience",
    /\b(?:experience|\d+\+? (?:years?|months?) (?:of )?(?:work|professional))\b/i,
  ],
  [
    "authorization",
    /\b(?:sponsor(?:ship)?|visas?|citizenship|work permits?|work authori[sz]ation|authori[sz]ed to work|right to work)\b/i,
  ],
];
export function extract(raw: unknown): Extraction {
  const { text, truncated } = visible(typeof raw === "string" ? raw : "");
  const details: DescriptionEvidence = {
    state: truncated ? "truncated" : text ? "read" : "missing",
    conflict: false,
    open: false,
    closing: "unknown",
    date: null,
    findings: [],
  };
  const skills = new Set<string>();
  const years = new Set<string>();
  const deadlines = new Set<string>();
  type Finding = DescriptionEvidence["findings"][number];
  const lines = text
    .replace(/ *\n[ \n]*/g, "\n")
    .replace(
      /\n(?=(?:(?:are|is|will be|shall be|would be|remain) )?(?:not|cannot|never|ineligible|excluded|prohibited|aren['’]t|are not|may not)\b)/gi,
      " ",
    )
    .replace(
      /\b(not eligible|ineligible|excluding|except|excluded|not open to|not)[: ]*\n+/gi,
      "$1 ",
    )
    .split(/\n+|(?<=[.!?;])\s+/);
  if (lines.length > 256) details.state = "truncated";
  for (const sentence of lines.slice(0, 256)) {
    const line = sentence.trim().slice(0, 600);
    if (sentence.length > 600) details.state = "truncated";
    if (!line) continue;
    function add(
      field: Field,
      value: string,
      strength: Finding["strength"],
      pattern: RegExp,
    ) {
      if (details.findings.length >= 12) {
        details.state = "truncated";
        return;
      }
      const start = Math.max(
        0,
        Math.min(line.length - 200, line.search(pattern) - 60),
      );
      const quote = line.slice(start, start + 200);
      details.findings.push({
        field,
        value: (value === line ? quote : value).slice(0, 120),
        quote,
        strength,
      });
    }
    const cohort = graduation(line);
    if (cohort) {
      years.add(cohort);
      add(
        "cohort",
        cohort,
        cohort === "conflict" ? "unclear" : "explicit",
        /\b(?:20\d{2}|(?:any|all) graduation)/i,
      );
    }
    const cutoff = closing(line);
    if (cutoff) {
      deadlines.add(cutoff);
      add(
        "deadline",
        cutoff,
        cutoff === "conflict" ? "unclear" : "explicit",
        cutoff === "rolling" ? /rolling|filled/i : anchor,
      );
    }
    const waiver =
      /\b(?:no [^.!?]{0,45}required|not required|not necessary)\b/i.test(line);
    const mixed =
      (waiver &&
        /[,()]|\brequired\b.*\brequired\b|\b(?:and|or|plus|also|must|mandatory)\b/i.test(
          line,
        )) ||
      /\b(?:but|however|whereas|although)\b/i.test(line) ||
      (preference.test(line) && mandatory.test(line));
    const waived = waiver && !mixed;
    const before = details.findings.length;
    const strength = mixed
      ? "unclear"
      : preference.test(line)
        ? "preferred"
        : mandatory.test(line)
          ? "required"
          : "unclear";
    for (const [field, pattern] of rules) {
      if (!pattern.test(line) || waived) continue;
      const restricted =
        field === "authorization" &&
        /\b(no|not|cannot|unavailable)\b/i.test(line);
      add(field, line, restricted ? "required" : strength, pattern);
    }
    const names = ["typescript", "sql", "python"].filter((name) =>
      new RegExp(`\\b${name}\\b`, "i").test(line),
    );
    if (
      names.length &&
      !waived &&
      !/\b(?:no|not|without|never)\b/i.test(line)
    ) {
      for (const name of names) skills.add(name);
      add(
        "skills",
        names.join(", "),
        strength,
        /\b(?:typescript|sql|python)\b/i,
      );
    } else if (
      (!waived && proficiency.test(line)) ||
      (!waived &&
        /\b(?:must|require[sd]?|mandatory|essential|need to|needs to)\b/i.test(
          line,
        ) &&
        details.findings.length === before &&
        (mixed ||
          /\b(?:required|mandatory|essential|must (?!graduate|be (?:in |from )?(?:the )?class))\b/i.test(
            line,
          ) ||
          (!cohort && !cutoff)))
    )
      add(
        "skills",
        line,
        strength,
        proficiency.test(line) ? proficiency : mandatory,
      );
  }
  const cohort = [...years][0];
  const cutoff = [...deadlines][0];
  let cohorts: number[] | null = null,
    deadline: string | null = null;
  if (years.size > 1 || cohort === "conflict") details.conflict = true;
  else if (cohort === "open") details.open = true;
  else if (cohort) cohorts = cohort.split(", ").map(Number);
  if (deadlines.size > 1 || cutoff === "conflict") {
    details.conflict = true;
    details.closing = "conflict";
  } else if (cutoff === "rolling") details.closing = "rolling";
  else if (cutoff?.length === 10) {
    details.closing = "date";
    details.date = cutoff;
  } else if (cutoff) {
    details.closing = "instant";
    deadline = cutoff;
  }
  return { details, cohorts, deadline, skills: [...skills] };
}
