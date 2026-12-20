import type { Answer, Decision, Packet } from "../../src/context-war/types";
export function score(
  packet: Packet,
  answer: Answer,
  expected: Decision,
  alternatives: string[][],
) {
  const { evidence, case_id, decision } = answer;
  if (
    case_id !== packet.case_id ||
    !["eligible", "ineligible", "insufficient_info"].includes(decision) ||
    !Array.isArray(evidence) ||
    !evidence.length ||
    evidence.length > 5 ||
    new Set(evidence).size !== evidence.length ||
    evidence.some((id) => !packet.documents.some((d) => d.id === id))
  )
    return 0;
  return (
    (decision === expected ? 40 : 0) +
    Math.max(
      ...alternatives.map(
        (ids) =>
          (120 * ids.filter((id) => evidence.includes(id)).length) /
          (ids.length + evidence.length),
      ),
    )
  );
}
