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
  if (clause.waived)
    return {
      label,
      status: "pass",
      detail: "The official amendment waives this requirement.",
      ids: policy,
    };
  const facts = sources.flatMap((r) =>
    r.facts
      .filter((f) => f.key === key)
      .map((f) => ({ id: r.id, value: f.value })),
  );
  const comparison = {
    ">=": "at least",
    ">": "more than",
    "<=": "at most",
    "<": "less than",
    "=": "exactly",
    in: "one of",
    not_in: "outside",
  };
  const target = Array.isArray(value) ? value.join(", ") : value;
  const unit = ["percentage", "tenth", "twelfth", "attendance"].includes(key)
    ? "%"
    : "";
  const rule =
    op === "=" && typeof value === "string"
      ? value
      : `${comparison[op]} ${target}${unit}`;
  const checks = facts.flatMap((f) =>
    f.value === null ? [] : [{ ...f, pass: meets(clause, f.value) }],
  );
  const yes = checks.find((f) => f.pass),
    no = checks.find((f) => !f.pass);
  if (yes && no)
    return {
      label,
      status: "conflict",
      detail: `${yes.value} meets the requirement and ${no.value} does not. Neither value takes precedence.`,
      ids: [...new Set([...policy, yes.id, no.id])],
    };
  const fact = yes ?? no;
  if (!fact)
    return {
      label,
      status: "missing",
      detail: facts.length
        ? `The result is pending. The policy requires ${rule}.`
        : `No official record confirms this requirement (${rule}).`,
      ids: [...policy, ...facts.slice(0, 1).map((f) => f.id)],
    };
  return {
    label,
    status: fact.pass ? "pass" : "fail",
    detail:
      key === "backlogs" && value === 0 && op === "<="
        ? fact.pass
          ? "No active backlogs. The policy allows none."
          : `${fact.value} active backlog${fact.value === 1 ? "" : "s"} on record. The policy allows none.`
        : `Recorded ${fact.value}${unit}. The policy requires ${rule}.`,
    ids: [...policy, fact.id],
  };
}
function alternatives(clause: Clause, sources: RecordInfo[], policy: string[]) {
  if (!clause.alternative) return;
  const options = [clause, clause.alternative].map((rule) => ({
    key: rule.key,
    check: assess(rule, sources, policy),
  }));
  const passing = options.filter((o) => o.check.status === "pass");
  const first = passing[0];
  if (first) return { check: first.check, keys: passing.map((o) => o.key) };
  const checks = options.map((o) => o.check);
  const gap = checks.find((c) => c.status !== "fail");
  const check: Check = {
    status: gap?.status ?? "fail",
    label: checks.map((c) => c.label).join(" or "),
    detail: checks.map((c) => `${c.label} — ${c.detail}`).join(" "),
    ids: [...new Set(checks.flatMap((c) => c.ids))],
  };
  return { check, keys: [] };
}

// Select the cutoff using the same resolved records as the grade. When
// both cutoffs agree, the branch is unnecessary even if it is disputed.
function cutoff(clause: Clause, sources: RecordInfo[], policy: string[]) {
  const exception = clause.branchCutoff;
  if (!exception) return;
  const ordinary = assess(clause, sources, policy);
  const special = assess(
    { ...clause, value: exception.minimum },
    sources,
    policy,
  );
  if (ordinary.status === special.status)
    return { check: ordinary, needsBranch: false };
  const branch = assess(
    { key: "branch", label: "Branch", op: "in", value: exception.branches },
    sources,
    policy,
  );
  if (branch.status === "missing" || branch.status === "conflict")
    return { check: branch, needsBranch: true };
  const grade = branch.status === "pass" ? special : ordinary;
  return {
    check: {
      ...grade,
      label: "Branch-specific CGPA",
      ids: [...new Set([...grade.ids, ...branch.ids])],
    },
    needsBranch: true,
  };
}

function resolveSources(ordered: RecordInfo[]) {
  const corrections = ordered.filter((r) => r.kind === "correction");
  return ordered
    .filter((r) => r.kind === "official" || r.kind === "correction")
    .map((r) => ({
      ...r,
      facts: r.facts.filter(
        (f) =>
          !corrections.some(
            (c) =>
              (c.supersedes.length
                ? c.supersedes.includes(r.id)
                : r.kind === "official") &&
              c.facts.some((x) => x.key === f.key),
          ),
      ),
    }));
}

function requirements(final: RecordInfo, ordered: RecordInfo[]) {
  const notices = ordered.filter((r) => r.kind === "amendment");
  const superseded = new Set(notices.flatMap((r) => r.supersedes));
  const amendments = notices
    .filter((r) => !superseded.has(r.id))
    .flatMap((r) =>
      r.clauses
        .filter(
          (c) => !c.waived || final.clauses.some((rule) => rule.key === c.key),
        )
        .map((clause) => ({ clause, policy: [final.id, r.id] })),
    );
  return [
    ...final.clauses
      .filter((c) => !amendments.some((a) => a.clause.key === c.key))
      .map((clause) => ({ clause, policy: [final.id] })),
    ...amendments,
  ];
}

// Every non-pending value agrees after conflict checks. Cover the remaining
// requirements exactly, branching on the one with fewest possible witnesses.
function shortestCover(
  rules: ReturnType<typeof requirements>,
  sources: RecordInfo[],
) {
  const fixed = new Set(rules.flatMap((r) => r.policy));
  const groups = rules
    .filter(({ clause }) => !clause.waived)
    .flatMap(({ clause, policy }) => {
      const options = alternatives(clause, sources, policy);
      if (options)
        return [
          sources.filter((r) =>
            r.facts.some(
              (f) => options.keys.includes(f.key) && f.value !== null,
            ),
          ),
        ];
      const keys = cutoff(clause, sources, policy)?.needsBranch
        ? [clause.key, "branch"]
        : [clause.key];
      return keys.map((key) =>
        sources.filter((r) =>
          r.facts.some((f) => f.key === key && f.value !== null),
        ),
      );
    })
    .sort((a, b) => a.length - b.length);
  let best: RecordInfo[] | undefined;
  function search(remaining: RecordInfo[][], chosen: RecordInfo[]) {
    if (
      chosen.length + fixed.size > 5 ||
      (best && chosen.length >= best.length)
    )
      return;
    const first = remaining[0];
    if (!first) {
      best = chosen;
      return;
    }
    const seen = new Set<string>();
    for (const r of first) {
      const missing = remaining.filter((group) => !group.includes(r));
      const signature = missing.map((group) => groups.indexOf(group)).join();
      if (seen.has(signature)) continue;
      seen.add(signature);
      search(missing, [...chosen, r]);
    }
  }
  search(groups, []);
  return best;
}
export function prove({ packet, records }: Extracted): Review {
  const ordered = [...records].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  );
  const policies = ordered.filter((r) => r.kind === "final");
  const usable = policies.filter((r) => r.clauses.length);
  const final =
    usable.find((r) => /\b(final|approved|confirmed)\b/i.test(r.quote)) ??
    usable[0] ??
    policies[0];
  const draft = ordered.find((r) => r.kind === "draft");
  const sources = resolveSources(ordered);
  const base = {
    case_id: packet.case_id,
    records: records.map(({ id, quote, reason, facts, kind }) => {
      const current = sources.find((r) => r.id === id);
      if (current && current.facts.length < facts.length)
        reason = current.facts.length
          ? "A correction replaces part of this record."
          : "Superseded by an official correction.";
      if (final && kind === "draft")
        reason = "The final policy replaces this draft.";
      if (kind === "final" && final && id !== final.id)
        reason = "This notice does not set the governing requirements.";
      // Only highlight a literal substring. Keep source headings visible outside the mark.
      const content = quote.match(/^[^:\n]{1,90}:\s+(.+)$/s)?.[1];
      const excerpt =
        content && (facts.length || kind === "final" || kind === "amendment")
          ? content.replace(/[.]$/, "").trim()
          : quote;
      return { id, quote: excerpt || quote, reason };
    }),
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
  const rules = requirements(final, ordered);
  const evaluate = (pool: RecordInfo[]) =>
    rules.map(
      ({ clause, policy }) =>
        alternatives(clause, pool, policy)?.check ??
        cutoff(clause, pool, policy)?.check ??
        assess(clause, pool, policy),
    );
  let checks = evaluate(sources);
  const ranked = [...checks].sort((a, b) => a.ids.length - b.ids.length);
  const blocker =
    ranked.find((c) => c.status === "fail") ??
    ranked.find((c) => c.status !== "pass");
  if (!blocker) {
    const chosen = shortestCover(rules, sources);
    if (!chosen)
      return {
        ...base,
        checks,
        decision: "insufficient_info",
        summary:
          "The requirements are met, but no complete proof fits the five-record limit. Review the full packet.",
        evidence: [final.id],
      };
    checks = evaluate(chosen);
  }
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
    : "Official records confirm all applicable requirements.";
  return { ...base, checks, decision, evidence, summary };
}
