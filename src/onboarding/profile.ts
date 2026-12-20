import { z } from "zod";
export const years = [
  "2026",
  "2027",
  "2028",
  "2029",
  "2030",
  "2031",
  "2032",
] as const;
export const roles = [
  "Software engineering",
  "Frontend",
  "Data science",
  "AI & ML",
  "Design",
  "Product",
  "Marketing",
  "DevOps",
] as const;
export const kinds = [
  "Internship",
  "Full-time",
  "Fellowship",
  "Scholarship",
  "Hackathon",
  "Research",
] as const;
export const modes = ["Remote", "Hybrid", "On-site"] as const;
export const fields = [
  "Computer science",
  "Engineering",
  "Design",
  "Business",
  "Mathematics",
  "Other",
] as const;
export const skills = [
  "TypeScript",
  "Python",
  "SQL",
  "React",
  "Java",
  "Figma",
  "Excel",
  "C++",
  "Git",
  "Docker",
  "Writing",
  "Research",
];
export const schema = z.strictObject({
  name: z.string().trim().max(40),
  year: z.enum(years),
  scope: z.enum(["india", "worldwide"]).optional(),
  field: z.enum(["", ...fields]),
  city: z.string().trim().max(60),
  roles: z.array(z.enum(roles)).max(roles.length),
  kinds: z.array(z.enum(kinds)).max(kinds.length),
  modes: z.array(z.enum(modes)).max(modes.length),
  skills: z.array(z.string().trim().min(1).max(36)).max(24),
});
export type Profile = z.infer<typeof schema>;
export const blank: Profile = {
  name: "",
  year: "2027",
  city: "",
  field: "",
  roles: [],
  kinds: [],
  modes: [],
  skills: [],
};
export const sample: Profile = {
  ...blank,
  name: "Mira",
  city: "Bengaluru",
  field: "Computer science",
  roles: ["Software engineering", "Frontend", "Data science"],
  kinds: ["Internship"],
  skills: ["TypeScript", "Python", "SQL"],
};
const saved = z.strictObject({
  profile: schema,
  ids: z.array(z.string().regex(/^[AB]-\d{3}$/)).max(48),
  status: z.enum(["complete", "partial", "unavailable", "uncached"]),
  sample: z.boolean(),
});
export type Saved = z.infer<typeof saved>;

export function parseSaved(raw: string | null): Saved | null {
  try {
    return raw ? (saved.safeParse(JSON.parse(raw)).data ?? null) : null;
  } catch {
    return null;
  }
}
const sampleKey = "sprout.sample.v1";
export function readSaved() {
  try {
    const sample = parseSaved(sessionStorage.getItem(sampleKey));
    return sample?.sample ? sample : null;
  } catch {
    return null;
  }
}
export function save(value: Saved | null) {
  try {
    if (value?.sample)
      sessionStorage.setItem(sampleKey, JSON.stringify(saved.parse(value)));
    else sessionStorage.removeItem(sampleKey);
    return true;
  } catch {
    return false;
  }
}

const retryKey = (isSample: boolean) =>
  isSample ? "sprout.sample.retry" : "sprout.personal.retry";
export function claimRequest(isSample: boolean) {
  const key = retryKey(isSample);
  const id = crypto.randomUUID();
  try {
    const prior = z.uuid().safeParse(sessionStorage.getItem(key));
    if (prior.success) return prior.data;
    sessionStorage.setItem(key, id);
  } catch {
    /* The caller keeps an in-memory copy. */
  }
  return id;
}
export function clearRequest(isSample: boolean) {
  try {
    sessionStorage.removeItem(retryKey(isSample));
  } catch {
    /* No persistent session available. */
  }
}

const legacyKey = "sprout.personal.v1";
export function localProfile() {
  try {
    const value = parseSaved(localStorage.getItem(legacyKey));
    return value && !value.sample ? value : null;
  } catch {
    return null;
  }
}
export function removeLocalProfile(value: Saved) {
  try {
    if (JSON.stringify(localProfile()) === JSON.stringify(value))
      localStorage.removeItem(legacyKey);
    return true;
  } catch {
    return false;
  }
}
