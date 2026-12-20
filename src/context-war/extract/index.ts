import type { Extracted, Packet } from "../types";

import { parse } from "./attributes";

import { names } from "./entities";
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
  // Resolve links without assuming that records arrive in chronological order.
  const roles = new Map(
    input.map(({ id, body }) => [id, identify(body, target)]),
  );
  const records = input.map(({ id, text, body, supersedes }) => {
    const source = supersedes
      .map((ref) => roles.get(ref))
      .find((kind) => kind && kind !== "other");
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
        : parse(body, isRule, kind === "amendment");
    if (
      kind === "correction" &&
      linked === "student" &&
      !data.facts.length &&
      supersedes.length === 1
    ) {
      const prior = input.find((r) => r.id === supersedes[0]);
      const original = prior && parse(prior.body, false).facts;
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
    return {
      id,
      kind,
      ...data,
      supersedes:
        kind === "correction" || kind === "amendment" ? supersedes : [],
      quote: text,
      reason: reasons[kind],
    };
  });
  return { packet, records };
}
