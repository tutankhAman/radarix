import type { Extracted, Packet } from "../types";

import { parse } from "./attributes";

import { identify, names, references } from "./scope";

const reasons = {
  final: "Governing eligibility policy",
  draft: "Provisional rules only",
  amendment: "Updates the drive requirements",
  official: "Official student record",
  correction: "Revises an earlier record",
  other: "Outside the case or from an unverified source",
};
export function extract(packet: Packet): Extracted {
  const target = names(packet.question);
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
      kind === "other" ? { clauses: [], facts: [] } : parse(body, isRule);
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
