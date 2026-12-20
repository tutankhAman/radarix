import { expect, it } from "vitest";
import { generate, quotas } from "../../src/context-war/evaluation/generate";
import { packetSchema } from "../../src/context-war/types";

it("generates reproducible, distinct 30-record cases with complete accepted sets", () => {
  const all = generate();
  expect(all).toHaveLength(1000);
  expect(new Set(all.map((r) => r.packet.case_id)).size).toBe(1000);
  expect(new Set(all.map((r) => JSON.stringify(r.packet.documents))).size).toBe(
    1000,
  );
  expect(JSON.stringify(generate()) === JSON.stringify(all)).toBe(true);
  for (const [category, quota] of Object.entries(quotas))
    expect(all.filter((r) => r.category === category)).toHaveLength(quota);
  for (const { packet, alternatives } of all) {
    packetSchema.parse(packet);
    const ids = new Set(packet.documents.map((d) => d.id));
    expect(ids.size).toBe(30);
    expect(alternatives.length).toBeGreaterThan(0);
    for (const set of alternatives) {
      expect(set.length).toBeGreaterThan(0);
      expect(set.length).toBeLessThanOrEqual(5);
      expect(new Set(set).size).toBe(set.length);
      expect(set.every((id) => ids.has(id))).toBe(true);
    }
  }
});
it("changes exactly one record in each of 500 pairs, with different expected outcomes", () => {
  const all = generate();
  for (let i = 0; i < all.length; i += 2) {
    const a = all[i],
      b = all[i + 1];
    if (!a || !b) throw Error("Missing pair");
    expect(a.decision).not.toBe(b.decision);
    expect(a.packet.question).toBe(b.packet.question);
    expect(
      a.packet.documents.filter(
        (d, j) => d.text !== b.packet.documents[j]?.text,
      ),
    ).toHaveLength(1);
    expect(a.packet.documents.map((d) => d.id)).toEqual(
      b.packet.documents.map((d) => d.id),
    );
  }
});

import {
  measure,
  stable,
  stats,
} from "../../src/context-war/evaluation/measure";

it("separates evidence from the decision and treats malformed output as invalid", async () => {
  const [a, b] = generate();
  if (!a || !b) throw Error("Expected generated pair");
  const send = async () =>
    Response.json({
      case_id: a.packet.case_id,
      evidence: a.alternatives[0],
      decision: b.decision,
    });
  const wrong = await measure(a, send);
  const invalid = await measure(b, send);
  expect(wrong).toMatchObject({ correct: false, evidence: 60, total: 60 });
  expect(invalid).toMatchObject({ correct: false, evidence: 0, total: 0 });
  expect(stats([wrong, invalid])).toMatchObject({
    n: 2,
    correct: 0,
    invalid: 1,
    pairs: 1,
    flips: 0,
    total: 30,
  });
  expect(stable(invalid, invalid)).toBe(false);
  expect(stable(wrong, wrong)).toBe(true);
});
