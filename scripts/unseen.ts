import type { Answer, Packet } from "../src/context-war/types";
import { score } from "../tests/context-war/score";
import { unseen } from "../tests/context-war/unseen";

const base = process.env.CW_URL?.trim();
const endpoint = new URL("/api/context-war", base || "https://local.invalid");
const local = base ? null : (await import("../src/context-war/worker")).default;

async function submit(packet: Packet) {
  const request = new Request(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(packet),
    signal: AbortSignal.timeout(15000),
  });
  const response = await (local ? local.fetch(request) : fetch(request));
  if (!response.ok) throw Error(`HTTP ${response.status}`);
  const answer: Answer = await response.json();
  if (
    !answer ||
    answer.case_id !== packet.case_id ||
    !["eligible", "ineligible", "insufficient_info"].includes(
      answer.decision,
    ) ||
    !Array.isArray(answer.evidence) ||
    !answer.evidence.length ||
    answer.evidence.length > 5 ||
    new Set(answer.evidence).size !== answer.evidence.length ||
    answer.evidence.some((id) => !packet.documents.some((d) => d.id === id))
  )
    throw Error("Invalid answer or evidence IDs");
  return answer;
}
console.log(
  "Independent release check · 24 hand-labeled packets",
  local ? "Local Worker handler" : endpoint.origin,
);
const rows = [];
for (const { packet, decision, alternatives } of unseen) {
  const start = performance.now();
  let answer: Answer | undefined;
  let error: string | undefined;
  try {
    answer = await submit(packet);
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  const ms = performance.now() - start;
  const points = answer ? score(packet, answer, decision, alternatives) : 0;
  rows.push({
    id: packet.case_id,
    decision,
    actual: answer?.decision ?? error,
    expectedIds: alternatives.map((a) => a.join(",")).join(" / "),
    receivedIds: answer?.evidence.join(",") ?? "-",
    points,
    ms,
    valid: !!answer,
  });
}
console.table(
  rows.map((r) => ({ ...r, points: r.points.toFixed(2), ms: r.ms.toFixed(2) })),
);
const correct = rows.filter((r) => r.valid && r.decision === r.actual).length;
const invalid = rows.filter((r) => !r.valid).length;
const timings = rows.map((r) => r.ms).sort((a, b) => a - b);
const sum = rows.reduce((s, r) => s + r.points, 0);
console.log({
  cases: rows.length,
  correct,
  perfect: rows.filter((r) => r.points === 100).length,
  invalid,
  evidenceMean: (sum - correct * 40) / rows.length,
  mean: sum / rows.length,
  p95ms: timings[Math.ceil(0.95 * rows.length) - 1],
});
if (invalid) process.exitCode = 1;
