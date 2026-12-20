import type { Extracted, Packet, RecordInfo } from "../types";

import { parse } from "./attributes";

import { names, studentRows } from "./entities";
import { identify, references } from "./scope";

const reasons = {
  final: "Governing eligibility policy",
  draft: "Provisional rules only",
  amendment: "Updates the drive requirements",
  official: "Official student record",
  correction: "Revises an earlier record",
  other: "Outside the case or from an unverified source",
};
export function extract(packet: Packet): Extracted {
  const target = names(packet);
  const ids = new Set(packet.documents.map((d) => d.id));
  const input = packet.documents.map(({ id, text }) => ({
    id,
    text,
    ...references(text, id, ids),
  }));
  // Memoize source resolution so a link can point forward, backward or
  // through another correction. A cycle alone cannot establish authority.
  const nodes = new Map(input.map((node) => [node.id, node]));
  const cache = new Map<string, RecordInfo>();
  const visiting = new Set<string>();
  function resolve(node: (typeof input)[number]): RecordInfo {
    const { id, text, body, supersedes } = node;
    const known = cache.get(id);
    if (known) return known;
    visiting.add(id);
    const parents = supersedes.flatMap((ref) => {
      const parent = nodes.get(ref);
      return parent && !visiting.has(ref) ? [resolve(parent)] : [];
    });
    visiting.delete(id);
    const source = parents.find((r) => r.kind !== "other")?.kind;
    const linked = !source
      ? undefined
      : source === "official" || source === "correction"
        ? "student"
        : "policy";
    const kind = identify(body, target, linked);
    const isRule = kind === "final" || kind === "draft" || kind === "amendment";
    const data =
      kind === "other"
        ? { clauses: [], facts: [] }
        : parse(
            isRule ? body : studentRows(body, target.student),
            isRule,
            kind === "amendment",
          );
    if (
      kind === "correction" &&
      linked === "student" &&
      !data.facts.length &&
      supersedes.length === 1
    ) {
      const original = parents[0]?.facts;
      // Only inherit a field when there is exactly one possible referent.
      const key = original?.length === 1 ? original[0]?.key : undefined;
      const value = body.match(
        /\b(?:value|corrected to|should read|now reads)\s*(?:is|:|=)?\s*(\d+(?:\.\d+)?)\b/i,
      )?.[1];
      if (
        key &&
        value &&
        ["cgpa", "backlogs", "attendance", "percentage"].includes(key)
      )
        data.facts.push({ key, value: Number(value) });
    }
    const result: RecordInfo = {
      id,
      kind,
      ...data,
      supersedes:
        kind === "correction" || kind === "amendment" ? supersedes : [],
      quote: text,
      reason: reasons[kind],
    };
    cache.set(id, result);
    return result;
  }
  return { packet, records: input.map(resolve) };
}
