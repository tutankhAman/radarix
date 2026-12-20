import type { Packet, Review } from "../types";

export const stages = [
  "Validating records",
  "Checking eligibility",
  "Verifying citations",
  "Saving to this device",
];
export type Workflow = {
  signal: AbortSignal;
  assistance?: { question: boolean; scans: number }[];
  update: (stage: number, done?: number) => void;
};

// Keep quick transitions readable without estimating network or extraction time.
export async function step<T>(
  flow: Workflow | undefined,
  index: number,
  work: () => Promise<T>,
) {
  if (!flow) return work();
  flow.signal.throwIfAborted();
  flow.update(index);
  const [result] = await Promise.all([
    work(),
    new Promise<void>((resolve) => setTimeout(resolve, 280)),
  ]);
  flow.signal.throwIfAborted();
  return result;
}

export function checkResponse(packet: Packet, result: Review) {
  const known = new Set(packet.documents.map((d) => d.id));
  const ids = result.evidence;
  if (
    result.case_id !== packet.case_id ||
    !Array.isArray(ids) ||
    ids.length < 1 ||
    ids.length > 5 ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !known.has(id)) ||
    !["eligible", "insufficient_info", "ineligible"].includes(result.decision)
  ) {
    throw Error(
      `Could not verify the response for ${packet.case_id}. Retry the review.`,
    );
  }
}
