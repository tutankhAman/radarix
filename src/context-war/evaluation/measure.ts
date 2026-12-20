import { score } from "../../../tests/context-war/score";
import type { Answer, Packet } from "../types";
import type { Trial } from "./generate";

type Post = (packet: Packet) => Promise<Response>;
export type Measurement = Trial & {
  answer?: Answer;
  error?: string;
  correct: boolean;
  evidence: number;
  total: number;
  elapsed: number;
};
function valid(packet: Packet, raw: unknown): raw is Answer {
  if (!raw || typeof raw !== "object") return false;
  const { case_id, decision, evidence } = raw as Partial<Answer>;
  return (
    case_id === packet.case_id &&
    (decision === "eligible" ||
      decision === "ineligible" ||
      decision === "insufficient_info") &&
    Array.isArray(evidence) &&
    evidence.length >= 1 &&
    evidence.length <= 5 &&
    new Set(evidence).size === evidence.length &&
    evidence.every((id) => packet.documents.some((d) => d.id === id))
  );
}
export async function measure(trial: Trial, post: Post): Promise<Measurement> {
  const start = performance.now();
  try {
    const response = await post(trial.packet);
    if (!response.ok) throw Error(`HTTP ${response.status}`);
    const answer: unknown = await response.json();
    const elapsed = performance.now() - start;
    if (!valid(trial.packet, answer)) throw Error("Invalid response");
    const correct = answer.decision === trial.decision;
    const total = score(
      trial.packet,
      answer,
      trial.decision,
      trial.alternatives,
    );
    return {
      ...trial,
      answer,
      correct,
      total,
      evidence: total - (correct ? 40 : 0),
      elapsed,
    };
  } catch (error) {
    return {
      ...trial,
      correct: false,
      total: 0,
      evidence: 0,
      elapsed: performance.now() - start,
      error: error instanceof Error ? error.message : "Request failed",
    };
  }
}
export function stats(rows: Measurement[]) {
  const n = rows.length;
  const times = rows.map((r) => r.elapsed).sort((a, b) => a - b);
  const mean = (key: "evidence" | "total") =>
    rows.reduce((s, r) => s + r[key], 0) / (n || 1);
  let flips = 0;
  for (let i = 0; i + 1 < n; i += 2)
    if (rows[i]?.correct && rows[i + 1]?.correct) flips++;
  return {
    n,
    correct: rows.filter((r) => r.correct).length,
    perfect: rows.filter((r) => r.total === 100).length,
    invalid: rows.filter((r) => r.error).length,
    evidence: mean("evidence"),
    total: mean("total"),
    p95ms: times[Math.ceil(0.95 * n) - 1] ?? 0,
    pairs: Math.floor(n / 2),
    flips,
  };
}
export function stable(a: Measurement, b: Measurement) {
  return Boolean(
    a.answer &&
      b.answer &&
      a.answer.decision === b.answer.decision &&
      a.answer.evidence.length === b.answer.evidence.length &&
      a.answer.evidence.every((id) => b.answer?.evidence.includes(id)),
  );
}
