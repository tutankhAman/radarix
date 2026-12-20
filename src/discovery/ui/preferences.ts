import type { Profile } from "../../onboarding/profile";
import type { Lead } from "../contracts";

const titles: Record<Profile["roles"][number], RegExp> = {
  "Software engineering":
    /\b(software|developer|back[ -]?end|full[ -]?stack|programmer)\b/i,
  Frontend: /\b(front[ -]?end|react|web developer|vue|angular)\b/i,
  "Data science": /\b(data|analytics|statistician)\b/i,
  "AI & ML": /\b(ai|ml|machine learning|artificial intelligence|nlp|llm)\b/i,
  Design: /\b(design(er)?|ui|ux|figma)\b/i,
  Product: /\bproduct\b/i,
  Marketing: /\b(marketing|seo|social media|growth)\b/i,
  DevOps: /\b(devops|infra(structure)?|site reliability|sre|cloud)\b/i,
};
function contains(text: string, phrase: string) {
  const safe = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `(?:^|[^\\p{L}\\p{N}+#])${safe}(?![\\p{L}\\p{N}+#])`,
    "iu",
  ).test(text);
}
function preference(lead: Lead, p: Profile) {
  const reasons: string[] = [];
  const role = p.roles.find((r) => titles[r].test(lead.title));
  if (role) reasons.push(role);
  if (p.kinds.includes("Internship") && lead.role === "internship")
    reasons.push("Internship");
  if (p.kinds.includes("Full-time") && /\bfull[ -]time\b/i.test(lead.title))
    reasons.push("Full-time");
  if (p.city && contains(lead.location, p.city)) reasons.push(p.city);
  const mode = p.modes.find((m) =>
    contains(`${lead.location} ${lead.title}`, m),
  );
  if (mode) reasons.push(mode);
  const skills = p.skills.filter(
    (skill) =>
      lead.skills.some((s) => s.toLowerCase() === skill.toLowerCase()) ||
      contains(lead.title, skill),
  );
  return {
    lead,
    reasons: [...new Set([...reasons, ...skills])],
    weight:
      (role ? 3 : 0) + reasons.length + Math.min(3, new Set(skills).size) * 2,
  };
}
export function orderLeads(rows: Lead[], p: Profile | undefined) {
  return rows
    .map((lead) =>
      p && ["confirmed", "likely", "review"].includes(lead.action)
        ? preference(lead, p)
        : { lead, reasons: [], weight: 0 },
    )
    .sort((a, b) => b.weight - a.weight);
}
