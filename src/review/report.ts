import type { Packet, Review } from "../types";

export const verdict = {
  eligible: "Eligible",
  ineligible: "Ineligible",
  insufficient_info: "Insufficient information",
};

export type Snapshot = {
  packet: Packet;
  result: Review;
  assistance?: { question: boolean; scans: number } | undefined;
};

export function decisionReason(result: Review) {
  const selected =
    result.decision === "eligible"
      ? result.checks
      : result.checks.filter(
          (check) => result.summary === `${check.label} · ${check.detail}`,
        );
  if (!selected.length) return result.summary;
  const sentences = selected
    .slice(0, 2)
    .map(({ label, detail, status, ids }) => {
      const threshold = detail.match(
        /^Recorded (\d+(?:\.\d+)?%?)\. The policy requires (at least|at most) (\d+(?:\.\d+)?%?)\.$/,
      );
      if (threshold) {
        const [, actual, direction, target] = threshold;
        const minimum = direction === "at least";
        const comparison =
          status === "pass" ? "meets" : minimum ? "falls below" : "exceeds";
        const corrected = result.records.some(
          (r) => r.kind === "correction" && ids.includes(r.id),
        );
        return `${corrected ? "Corrected " : ""}${label} ${actual} ${comparison} the ${minimum ? "minimum" : "maximum"} of ${target}.`;
      }
      if (detail.startsWith("No active backlogs."))
        return "No active backlogs.";
      if (status === "conflict")
        return `Official records disagree on ${label}. ${detail}`;
      return `${label} · ${detail}`;
    });
  if (selected.length > 2)
    sentences.push(`All ${selected.length} requirements are met.`);
  return sentences.join(" ");
}
export function reviewMethod({ result, assistance }: Snapshot) {
  const actions = [];
  if (assistance?.scans)
    actions.push(
      `read ${assistance.scans} scanned ${assistance.scans === 1 ? "page" : "pages"}`,
    );
  if (assistance?.question) actions.push("drafted the question");
  if (result.engine === "hybrid") actions.push("extracted measurements");
  return [
    actions.length ? `Meta Muse Ember 1.1 ${actions.join(" and ")}.` : "",
    result.engine === "fallback"
      ? "Additional values could not be verified."
      : "",
    "Radarix applied the eligibility rules and selected the citations.",
  ]
    .filter(Boolean)
    .join(" ");
}

export function formatReport(snapshot: Snapshot) {
  const { packet, result } = snapshot;
  return [
    packet.question,
    packet.case_id,
    "",
    verdict[result.decision],
    decisionReason(result),
    "",
    "Requirements",
    ...result.checks.map(
      (c) => `${c.label} (${c.status}) · ${c.detail} [${c.ids.join(", ")}]`,
    ),
    "",
    "Cited records",
    ...result.evidence.map(
      (id) => `[${id}] ${packet.documents.find((d) => d.id === id)?.text}`,
    ),
    "",
    ...(result.guidance?.map((g) => g.text) ?? []),
    "",
    reviewMethod(snapshot),
    "Radarix · Fictional placement review",
  ].join("\n");
}

export function downloadReport(snapshot: Snapshot) {
  const { packet } = snapshot;
  const content = formatReport(snapshot);
  const url = URL.createObjectURL(
    new Blob([content], { type: "text/plain;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `Radarix-${packet.case_id.replace(/[^a-z0-9_-]/gi, "_").slice(0, 80)}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
