import type { Decision } from "../../src/contracts/result";
export function main({ decisions }: { decisions: Decision[] }) {
  const eligible = decisions.filter((d) => d.state === "eligible");
  const questions = decisions
    .filter((d) => d.state === "held")
    .map(({ group, question, reasonCode }) => ({
      key: group.canonicalId,
      question,
      reasonCode,
    }));
  return {
    eligible,
    questions,
    reviewCount: questions.length,
    eligibleCount: eligible.length,
  };
}
