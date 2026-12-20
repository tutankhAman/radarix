import type { Clause, Extracted, RecordInfo, Review } from "../types";

type Check = Review["checks"][number];
function meets(clause: Clause, actual: number | string) {
  const { op, value } = clause;
  const norm = (v: string | number) => String(v).trim().toLowerCase();
  if (op === "in" || op === "not_in" || op === "=") {
    const found = (Array.isArray(value) ? value : [value]).some(
      (x) => norm(x) === norm(actual),
    );
    return op === "not_in" ? !found : found;
  }
  const a = Number(actual),
    b = Number(value);
  switch (op) {
    case ">=":
      return a >= b;
    case "<=":
      return a <= b;
    case ">":
      return a > b;
    case "<":
      return a < b;
  }
}
function assess(
  clause: Clause,
  sources: RecordInfo[],
  policy: string[],
): Check {
  const { key, label, op, value } = clause;
  const facts = sources.flatMap((r) =>
    r.facts
      .filter((f) => f.key === key)
      .map((f) => ({ id: r.id, value: f.value })),
  );
  const rule = [
    label,
    op,
    Array.isArray(value) ? value.join(", ") : value,
  ].join(" ");
  const checks = facts.flatMap((f) =>
    f.value === null ? [] : [{ ...f, pass: meets(clause, f.value) }],
  );
  const yes = checks.find((f) => f.pass),
    no = checks.find((f) => !f.pass);
  if (yes && no)
    return {
      label,
      status: "conflict",
      detail: `${yes.value} meets the requirement and ${no.value} does not. Both records have equal authority.`,
      ids: [...policy, yes.id, no.id],
    };
  const fact = yes ?? no;
  if (!fact)
    return {
      label,
      status: "missing",
      detail: facts.length
        ? `The result is pending. Required: ${rule}.`
        : `No official record confirms this requirement (${rule}).`,
      ids: [...policy, ...facts.slice(0, 1).map((f) => f.id)],
    };
  return {
    label,
    status: fact.pass ? "pass" : "fail",
    detail: `Recorded value: ${fact.value}. Required: ${rule}.`,
    ids: [...policy, fact.id],
  };
}
export function prove({ packet, records }: Extracted): Review {
  const ordered = [...records].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  );
  const final = ordered.find((r) => r.kind === "final");
  const draft = ordered.find((r) => r.kind === "draft");
  const base = {
    case_id: packet.case_id,
    records: records.map(({ id, quote, reason }) => ({ id, quote, reason })),
  };
  if (!final?.clauses.length) {
    const evidence = [
      final?.id ?? draft?.id ?? ordered[0]?.id ?? packet.documents[0]?.id ?? "",
    ];
    const summary = final
      ? "The final policy has no recognized requirements."
      : draft
        ? "A draft cannot establish eligibility. A final policy is needed."
        : "No final policy was identified for this drive.";
    return {
      ...base,
      decision: "insufficient_info",
      summary,
      evidence,
      checks: [
        {
          label: "Final policy",
          status: "missing",
          ids: evidence,
          detail: summary,
        },
      ],
    };
  }
  const sources = ordered.filter(
    (r) => r.kind === "official" || r.kind === "correction",
  );
  const checks = final.clauses.map((c) => assess(c, sources, [final.id]));
  const blocker =
    checks.find((c) => c.status === "fail") ??
    checks.find((c) => c.status !== "pass");
  const evidence = [
    ...new Set((blocker ? [blocker] : checks).flatMap((c) => c.ids)),
  ];
  const decision = blocker
    ? blocker.status === "fail"
      ? "ineligible"
      : "insufficient_info"
    : "eligible";
  const summary = blocker
    ? `${blocker.label} · ${blocker.detail}`
    : "Official records confirm every requirement in the final policy.";
  return { ...base, checks, decision, evidence, summary };
}
