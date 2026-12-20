import { extract } from "../extract";
import type { Extracted, RecordInfo, Review } from "../types";
import { prove } from "./index";

// Verify the claimed proof against resolved policy and facts, independently
// of the search order. Gaps require the whole packet to establish absence.
export function verify(input: Extracted, result: Review) {
  const issues: string[] = [];
  const { evidence, decision, checks } = result;
  const cited = new Set(evidence);
  const table = new Map(input.records.map((r) => [r.id, r]));
  if (
    cited.size !== evidence.length ||
    !cited.size ||
    cited.size > 5 ||
    evidence.some((id) => !table.has(id))
  )
    issues.push("The citation set is invalid.");
  if (
    !evidence.some((id) =>
      ["final", "draft"].includes(table.get(id)?.kind ?? ""),
    )
  )
    issues.push("A policy or draft is missing.");
  if (evidence.some((id) => table.get(id)?.kind === "other"))
    issues.push("A citation has no authority.");
  const complete = checks.filter((c) => c.ids.every((id) => cited.has(id)));
  const status = checks.some((c) => c.status === "fail")
    ? "ineligible"
    : checks.every((c) => c.status === "pass")
      ? "eligible"
      : "insufficient_info";
  if (status !== decision)
    issues.push(
      "The requirements and verdict disagree or exceed the citation budget.",
    );
  if (
    decision === "eligible"
      ? checks.length !== complete.length
      : !complete.some((c) =>
          decision === "ineligible"
            ? c.status === "fail"
            : c.status === "missing" || c.status === "conflict",
        )
  )
    issues.push("The proof omits a required source.");
  if (evidence.some((id) => !complete.some((c) => c.ids.includes(id))))
    issues.push("The proof contains an unused citation.");
  if (
    result.records.some(
      (r) =>
        !input.packet.documents.some(
          (d) => d.id === r.id && d.text.includes(r.quote),
        ),
    )
  )
    issues.push("A quoted passage is absent.");
  return { valid: !issues.length, messages: issues };
}
function link(records: RecordInfo[], record: RecordInfo) {
  if (record.kind === "draft")
    return records.filter((r) => r.kind === "final").map((r) => r.id);
  return records
    .filter(
      (r) =>
        r.kind === "correction" &&
        (r.supersedes.includes(record.id) ||
          (!r.supersedes.length && record.kind === "official")) &&
        r.facts.some((f) => record.facts.some((a) => a.key === f.key)),
    )
    .map((r) => r.id);
}
function guide(
  input: Extracted,
  review: Review,
): NonNullable<Review["guidance"]> {
  const items: NonNullable<Review["guidance"]> = [];
  for (const check of review.checks) {
    const { status, label, ids } = check;
    if (status === "pass") continue;
    const records = ids.map((id) => input.records.find((r) => r.id === id));
    const facts = records.filter(
      (r) => r?.kind === "official" || r?.kind === "correction",
    );
    if (status === "conflict") {
      items.push({
        text: `Ask the registrar to reconcile ${facts.map((f) => f?.id).join(" and ")} and confirm the current ${label.toLowerCase()}.`,
      });
      continue;
    }
    if (status === "missing") {
      if (
        records.some((r) =>
          r?.clauses.some(
            (c) => c.label === label && c.key.startsWith("unresolved-"),
          ),
        )
      ) {
        items.push({
          text: `Ask the placement office to clarify the policy for ${label.toLowerCase()} before checking student records.`,
        });
        continue;
      }
      items.push({
        text:
          label === "Final policy"
            ? "Request the final drive policy from the placement office."
            : `Request an official ${label.toLowerCase().includes("backlog") ? "exam cell" : "registrar"} record confirming ${label.toLowerCase()}.`,
      });
      continue;
    }
    const clause = records
      .flatMap((r) => r?.clauses ?? [])
      .findLast((c) => c.label === label);
    const source = facts[0];
    const actual = source?.facts.find((f) => f.key === clause?.key)?.value;
    if (
      source &&
      clause &&
      typeof actual === "number" &&
      typeof clause.value === "number" &&
      [">=", "<=", "="].includes(clause.op)
    ) {
      const target = clause.value;
      const delta = Number(Math.abs(actual - target).toFixed(6));
      let matches = 0;
      const text = source.quote.replace(/\b\d+(?:\.\d+)?\b/g, (n) => {
        if (Number(n) !== actual) return n;
        matches++;
        return String(target);
      });
      const advice = `${label} would need to ${actual < target ? "increase" : "decrease"} by ${delta}, from ${actual} to ${target}.`;
      if (matches === 1 && text !== source.quote) {
        const trial = prove(
          extract({
            ...input.packet,
            documents: input.packet.documents.map((d) =>
              d.id === source.id ? { ...d, text } : d,
            ),
          }),
        );
        if (
          trial.checks.some((c) => c.label === label && c.status === "pass")
        ) {
          items.push({
            text: advice,
            trial: { id: source.id, text, decision: trial.decision },
          });
          continue;
        }
      }
      items.push({ text: advice });
      continue;
    }
    items.push({
      text: `Review ${label.toLowerCase()} against ${ids[0]}. ${check.detail}`,
    });
  }
  return items;
}
export function explain(
  input: Extracted,
  review: Review,
  verification = verify(input, review),
): Review {
  const table = new Map(input.records.map((r) => [r.id, r]));
  return {
    ...review,
    verification,
    guidance: guide(input, review),
    records: review.records.map((r) => {
      const raw = table.get(r.id);
      return raw
        ? {
            ...r,
            kind: raw.kind,
            supersedes: raw.supersedes,
            replacedBy: link(input.records, raw),
          }
        : r;
    }),
  };
}
