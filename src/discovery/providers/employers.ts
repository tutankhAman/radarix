import { z } from "zod";
import type { Listing, Scope, Source } from "../contracts";
import { safeLink } from "./links";
import { described, skills, text, timestamp } from "./normalize";

export const employers = {
  greenhouse: {
    company: "Canonical",
    url: "https://boards-api.greenhouse.io/v1/boards/canonical/jobs",
  },
  ashby: {
    company: "Sarvam",
    url: "https://api.ashbyhq.com/posting-api/job-board/sarvam",
  },
  lever: {
    company: "FamPay",
    url: "https://api.lever.co/v0/postings/fampay?mode=json",
  },
} satisfies Record<
  Exclude<Source, "jobicy" | "himalayas">,
  { company: string; url: string }
>;
type Employer = keyof typeof employers;

const greenhouse = z
  .object({
    id: z.int().positive(),
    title: text,
    location: z.object({ name: text }),
    absolute_url: z.string(),
    updated_at: timestamp,
  })
  .transform((r) => ({
    id: String(r.id),
    title: r.title,
    location: r.location.name,
    url: r.absolute_url,
    publishedAt: r.updated_at,
    description: undefined,
    intern: false,
    listed: true,
  }));
const ashby = z
  .object({
    id: z.uuid(),
    title: text,
    location: text,
    jobUrl: z.string(),
    publishedAt: timestamp,
    isListed: z.boolean(),
    employmentType: z.string().optional(),
    descriptionPlain: z.string().optional(),
  })
  .transform((r) => ({
    id: r.id,
    title: r.title,
    location: r.location,
    url: r.jobUrl,
    publishedAt: r.publishedAt,
    description: r.descriptionPlain,
    intern: r.employmentType === "Intern",
    listed: r.isListed,
  }));
const lever = z
  .object({
    id: z.uuid(),
    text,
    hostedUrl: z.string(),
    categories: z.object({ location: text, commitment: z.string().optional() }),
    createdAt: z.int().min(1_000_000_000_000).max(253402300799999),
    descriptionPlain: z.string().optional(),
    lists: z
      .array(z.object({ text: z.string(), content: z.string() }))
      .optional(),
    additionalPlain: z.string().optional(),
  })
  .transform((r) => ({
    id: r.id,
    title: r.text,
    location: r.categories.location,
    url: r.hostedUrl,
    publishedAt: new Date(r.createdAt).toISOString(),
    description: [
      r.descriptionPlain,
      ...(r.lists ?? []).flatMap((list) => [list.text, list.content]),
      r.additionalPlain,
    ]
      .filter(Boolean)
      .join("\n"),
    intern: /^intern(ship)?$/i.test(r.categories.commitment ?? ""),
    listed: true,
  }));

function classify(title: string, intern: boolean) {
  if (
    /\b(senior|sr|staff|principal|director|lead|intern program manager)\b/i.test(
      title,
    )
  )
    return;
  if (intern || /\b(intern|internship)\b/i.test(title)) return "internship";
  if (/\b(junior|jr)\b/i.test(title)) return "junior";
  if (/\b(entry[ -]level|new grad|graduate|fresher)\b/i.test(title))
    return "entry-level";
}

// Employer feeds contain every role. Skip valid out-of-scope jobs separately from malformed records.
export function employerListing(
  source: Employer,
  input: unknown,
  scope: Scope,
): Listing | null | undefined {
  const parsed = { greenhouse, ashby, lever }[source].safeParse(input);
  if (!parsed.success) return null;
  const r = parsed.data;
  if (!r.listed) return;
  if (!safeLink(source, r.url) || !r.url.endsWith(`/${r.id}`)) return null;
  const role = classify(r.title, r.intern);
  if (!role) return;
  const place = r.location
    .replace(/^(?:home based|remote)\s*[-,:]\s*/i, "")
    .replace(/\s*\((?:remote|hybrid|on-site)\)$/i, "");
  const worldwide = /^(worldwide|anywhere|global)$/i.test(place);
  const india =
    /^(?:india|(?:bengaluru|bangalore|mumbai|(?:new )?delhi|gurugram|gurgaon|hyderabad|pune|chennai|noida|kolkata|ahmedabad)(?:, (?:[a-z ]+, )?india)?)$/i.test(
      place,
    );
  if (!worldwide && !(scope === "india" && india)) return;
  return {
    source,
    id: `${source}:${r.id}`,
    company: employers[source].company,
    title: r.title,
    location: r.location,
    url: r.url,
    publishedAt: r.publishedAt,
    expiresAt: null,
    role,
    region: "yes",
    ...described(r.description, skills(r.title)),
  };
}
