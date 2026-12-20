import { object } from "../../src/contracts/feed";
import type { Decision, Ranked } from "../../src/contracts/result";
import { policy } from "./policy";

export function main({ decisions }: { decisions: Decision[] }) {
  const scored: Ranked[] = [];
  for (const item of decisions) {
    if (item.state !== "eligible") continue;
    const {
      key,
      sourceId,
      title,
      organizer,
      type,
      sourceUrl,
      deadline,
      eligibility,
      raw,
    } = item.group.chosen;
    if (
      !sourceId ||
      !title ||
      !organizer ||
      !type ||
      !sourceUrl ||
      !deadline ||
      !eligibility ||
      item.group.reviewRequired
    )
      throw Error("Incomplete eligible record");
    const skills = object(raw) && Array.isArray(raw.skills) ? raw.skills : [];
    const explicit = new Set(
      skills
        .filter((v): v is string => typeof v === "string")
        .map((v) => v.trim().toLowerCase()),
    );
    const matches = policy.skills.filter((v) => explicit.has(v));
    const preferred = type === policy.preferredType;
    const contributions = [
      {
        rule: "preferred-type",
        points: preferred ? policy.typeWeight : 0,
        reason: preferred
          ? "Matches the preferred internship type."
          : "Outside the preferred opportunity type.",
      },
      {
        rule: "listed-skills",
        points:
          Math.round(
            (100 * policy.skillWeight * matches.length) / policy.skills.length,
          ) / 100,
        reason: matches.length
          ? `Listed skill matches include ${matches.join(", ")}.`
          : "No matching skills were explicitly listed.",
      },
    ];
    const fitScore = contributions.reduce((sum, c) => sum + c.points, 0);
    const whyItFits = `Open to the class of ${item.year}. ${contributions.map((c) => c.reason).join(" ")}`;
    scored.push({
      key,
      canonicalId: item.group.canonicalId,
      sourceId,
      title,
      organizer,
      type,
      sourceUrl,
      deadline,
      eligibility,
      year: item.year,
      fitScore,
      whyItFits,
      contributions,
      evidence: item.evidence,
      reviewStatus: "clear",
      action: "shortlisted",
    });
  }
  return { scored };
}
