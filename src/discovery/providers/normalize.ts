import { z } from "zod";
import { instant } from "../../../workflows/nodes/instant";
import type { Evidence, Listing, Scope } from "../contracts";
import { extract } from "../extract";
import { remember } from "../fit/passages";
import { safeLink } from "./links";

const entities = new Map([
  ["&amp;", "&"],
  ["&quot;", '"'],
  ["&#039;", "'"],
  ["&#8217;", "’"],
  ["&nbsp;", " "],
]);
export const text = z
  .string()
  .max(512)
  .transform((value) =>
    value
      .replace(
        /&(?:amp|quot|#039|#8217|nbsp);/g,
        (match) => entities.get(match) ?? match,
      )
      .replace(/\s+/gu, " ")
      .trim(),
  )
  .pipe(
    z
      .string()
      .min(1)
      .max(200)
      .refine((value) => !/[<>\p{Cc}\p{Bidi_Control}]/u.test(value)),
  );
const tags = z.array(text).max(100);

export function skills(title: string, labels: string[] = []) {
  const words = new Set(
    [title, ...labels]
      .join(" ")
      .toLowerCase()
      .split(/[^a-z0-9]+/),
  );
  return ["typescript", "sql", "python"].filter((skill) => words.has(skill));
}
export const timestamp = z
  .string()
  .transform(instant)
  .pipe(z.number())
  .transform((ms) => new Date(ms).toISOString());
export function described(raw: unknown, tags: string[]) {
  const { skills: mentioned, ...facts } = extract(raw);
  const stated = mentioned.filter((skill) =>
    facts.details.findings.some(
      (f) =>
        f.field === "skills" &&
        f.strength !== "unclear" &&
        f.value.split(", ").includes(skill),
    ),
  );
  return { ...facts, skills: [...new Set([...tags, ...stated])] };
}
const job = z.object({
  jobDescription: z.unknown().optional(),
  id: z.int().positive(),
  url: z.string().refine((url) => safeLink("jobicy", url)),
  jobTitle: text,
  companyName: text,
  jobGeo: text,
  jobLevelSlugs: tags,
  jobTypeSlugs: tags,
  pubDate: timestamp,
  expiryDate: timestamp.nullable(),
});

function jobicyRegion(location: string, scope: Scope): Evidence {
  const names = location
    .toLowerCase()
    .split(",")
    .map((s) => s.trim());
  if (names.includes("anywhere") || names.includes("worldwide")) return "yes";
  if (scope === "worldwide") return "no";
  if (names.includes("india")) return "yes";
  return "unknown";
}

export function jobicy(input: unknown, scope: Scope): Listing | null {
  const parsed = job.safeParse(input);
  if (!parsed.success) return null;
  const row = parsed.data;
  if (!row.url.startsWith(`https://jobicy.com/jobs/${row.id}-`)) return null;
  const role = row.jobTypeSlugs.includes("internship")
    ? "internship"
    : row.jobLevelSlugs.includes("entry-level")
      ? "entry-level"
      : row.jobLevelSlugs.includes("junior")
        ? "junior"
        : null;
  if (!role) return null;
  const listing: Listing = {
    source: "jobicy",
    id: `jobicy:${row.id}`,
    title: row.jobTitle,
    company: row.companyName,
    location: row.jobGeo,
    url: row.url,
    publishedAt: row.pubDate,
    expiresAt: row.expiryDate,
    region: jobicyRegion(row.jobGeo, scope),
    role,
    ...described(row.jobDescription, skills(row.jobTitle)),
  };
  remember(listing, row.jobDescription);
  return listing;
}

const seconds = z
  .int()
  .min(1)
  .max(253402300799)
  .transform((value) => new Date(value * 1000).toISOString());
const post = z.object({
  description: z.unknown().optional(),
  guid: z
    .string()
    .refine((url) => safeLink("himalayas", url) && !url.includes("?")),
  applicationLink: z.string().refine((url) => safeLink("himalayas", url)),
  title: text,
  companyName: text,
  locationRestrictions: z.array(text).max(256).optional(),
  timezoneRestrictions: z.array(z.number().min(-12).max(14)).max(128),
  employmentType: text,
  seniority: tags,
  categories: tags.optional(),
  pubDate: seconds,
  expiryDate: seconds,
});
// The board represents unrestricted time zones as either [] or its entire offset list.
const offsets = [
  -11, -10, -9.5, -9, -8, -7, -6, -5, -4, -3.5, -3, -2, -1, 0, 1, 2, 3, 3.5, 4,
  4.5, 5, 5.5, 5.75, 6, 6.5, 7, 8, 8.75, 9, 9.5, 10, 10.5, 11, 12, 12.75, 13,
  14,
];
function coverage(
  row: z.infer<typeof post>,
  scope: Scope,
): Pick<Listing, "region" | "location"> {
  const countries = row.locationRestrictions ?? [];
  const zones = new Set(row.timezoneRestrictions);
  const unrestricted = !zones.size || offsets.every((n) => zones.has(n));
  const matching =
    scope === "india"
      ? (!countries.length || countries.some((c) => /^(india|in)$/i.test(c))) &&
        (!zones.size || zones.has(5.5))
      : !countries.length && unrestricted;
  const label = countries.length
    ? countries.slice(0, 3).join(", ") +
      (countries.length > 3 ? ` +${countries.length - 3}` : "")
    : "Worldwide";
  return {
    region: matching ? "yes" : "no",
    location: unrestricted ? label : `${label} · Time zone restrictions`,
  };
}

export async function himalayas(
  input: unknown,
  scope: Scope,
): Promise<Listing | null> {
  const parsed = post.safeParse(input);
  if (!parsed.success) return null;
  const row = parsed.data;
  if (row.applicationLink.split("?")[0] !== row.guid) return null;
  const role =
    row.employmentType === "Intern"
      ? "internship"
      : row.seniority.includes("Entry-level")
        ? "entry-level"
        : null;
  if (!role) return null;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(row.guid),
  );
  const key = Array.from(new Uint8Array(digest, 0, 16), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  return {
    source: "himalayas",
    id: `himalayas:${key}`,
    title: row.title,
    company: row.companyName,
    url: row.applicationLink,
    publishedAt: row.pubDate,
    expiresAt: row.expiryDate,
    ...coverage(row, scope),
    role,
    ...described(row.description, skills(row.title, row.categories)),
  };
}
