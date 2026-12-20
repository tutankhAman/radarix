import { instant } from "../../../workflows/nodes/instant";

const months =
  "january february march april may june july august september october november december".split(
    " ",
  );
const pad = (n: number) => String(n).padStart(2, "0");
function calendar(value: string) {
  const iso = /^(\d{4}-\d{2}-\d{2})(?=T|\b)/i.exec(value);
  if (iso) return { day: iso[0], tail: value.slice(iso[0].length) };
  const date =
    /^(?:(\d{1,2})(?:st|nd|rd|th)? ([a-z]+)|([a-z]+) (\d{1,2})(?:st|nd|rd|th)?),? (\d{4})\b/i.exec(
      value,
    );
  if (!date) return null;
  const name = (date[2] ?? date[3])?.toLowerCase();
  const month =
    months.findIndex((m) => m === name || m.slice(0, 3) === name) + 1;
  return {
    day: `${date[5]}-${pad(month)}-${pad(Number(date[1] ?? date[4]))}`,
    tail: value.slice(date[0].length),
  };
}
export const anchor =
  /\b(?:apply (?:by|before|until)|applications? (?:close[sd]?|end[sd]?|due|accepted until|must be (?:received|submitted) by)|submit (?:your )?applications? by|application deadline|deadline (?:to apply|for applications?)|last date (?:to apply|for applications?))\b|^deadline\b/i;
export function closing(line: string) {
  const rolling =
    /\b(?:applications? (?:are )?(?:(?:not )?(?:accepted|reviewed|considered) )?(?:on )?(?:a )?rolling (?:basis|deadline)|rolling applications?|(?:apply|applications? (?:accepted|open)) until (?:the (?:role|position) is )?filled)\b/i.test(
      line,
    );
  const match = anchor.exec(line);
  if (!rolling && !match) return null;
  if (/\b(?:not|no longer|except|previous|extended from)\b/i.test(line))
    return "conflict";
  if (
    rolling &&
    (!match || /until (?:the (?:role|position) is )?filled[.!]?$/i.test(line))
  )
    return "rolling";
  if (!match) return null;
  const value = line
    .slice(match.index + match[0].length)
    .replace(/^[\s:–-]*(?:(?:is|on|by) )?/i, "");
  if (
    /^(?:apply by )?(?:sending|submitting|emailing|clicking|visiting|uploading|completing)\b/i.test(
      value,
    )
  )
    return null;
  if (/^rolling(?: basis)?[.!]?$/i.test(value)) return "rolling";
  const date = calendar(value);
  if (!date || rolling || instant(`${date.day}T00:00:00Z`) === null)
    return "conflict";
  const tail = date.tail.trim().replace(/[.!]$/, "");
  if (!tail) return date.day;
  const clock =
    /^(?:,?\s*(?:at |T)?)?(\d{1,2})(?::(\d{2})(?::(\d{2}))?)?\s*(am|pm)?\s*(Z|UTC|GMT|India Standard Time|[+-]\d\d:\d\d)$/i.exec(
      tail,
    );
  if (!clock || (!clock[2] && !clock[4])) return "conflict";
  let h = Number(clock[1]);
  if (clock[4]) {
    if (h < 1 || h > 12) return "conflict";
    h = (h % 12) + (clock[4].toLowerCase() === "pm" ? 12 : 0);
  }
  const zone = clock[5]
    ?.replace(/^(gmt|utc|z)$/i, "Z")
    .replace(/^india standard time$/i, "+05:30");
  const ms = instant(
    `${date.day}T${pad(h)}:${clock[2] ?? "00"}:${clock[3] ?? "00"}${zone}`,
  );
  return ms === null ? "conflict" : new Date(ms).toISOString();
}
