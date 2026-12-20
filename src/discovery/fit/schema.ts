import { z } from "zod";
export const kinds = [
  "skill",
  "degree",
  "field",
  "enrolled",
  "penultimate",
  "final",
  "graduate",
  "cohort",
  "experience",
  "authorization",
  "deadline",
  "other",
] as const;
const fact = z
  .strictObject({
    kind: z.enum(kinds),
    level: z.enum(["preferred", "required", "unclear"]),
    quote: z
      .string()
      .trim()
      .min(3)
      .max(180)
      .regex(/^[^<>@]*$/),
    value: z.string().trim().min(1).max(60),
  })
  .refine(
    (f) =>
      f.quote.includes(f.value) &&
      !f.quote.includes("[redacted]") &&
      !/https?:|www\./i.test(f.quote),
  )
  .refine(
    (f) =>
      f.kind !== "experience" ||
      /^[^\d]*(\d{1,2}(?:\s*(?:[-–]|to)\s*\d{1,2}|\+)?)\s*(?:yrs?|years?)\b/i.exec(
        f.quote,
      )?.[1] === f.value,
  )
  .refine((f) => f.kind !== "cohort" || /^20\d\d$/.test(f.value));
export const extraction = z.strictObject({ facts: z.array(fact).max(10) });
export const report = extraction.extend({ partial: z.boolean() });
export type Report = z.infer<typeof report>;
export type Fact = Report["facts"][number];
export function verify(raw: unknown, text: string, partial: boolean): Report {
  const obj = typeof raw === "string" ? JSON.parse(raw) : raw;
  const envelope = z
    .strictObject({ facts: z.array(z.unknown()).max(10) })
    .parse(obj);
  const facts: Fact[] = [];
  for (const item of envelope.facts) {
    const parsed = fact.safeParse(item);
    if (!parsed.success) continue;
    const f = parsed.data;
    const offset = text.indexOf(f.quote);
    if (offset < 0) continue;
    if (f.kind === "experience" || f.kind === "cohort") {
      const prefix = text.slice(0, offset + f.quote.indexOf(f.value));
      if (/(?:\d[.,–—-]?|\d\s*(?:to|[-–—/⁄])\s*)$/i.test(prefix)) continue;
    }
    facts.push(f);
  }
  if (!facts.length && envelope.facts.length)
    throw Error("Unsupported evidence");
  const unique = [
    ...new Map(facts.map((f) => [JSON.stringify(f), f])).values(),
  ];
  return {
    facts: unique,
    partial:
      partial || unique.length !== envelope.facts.length || facts.length === 10,
  };
}
