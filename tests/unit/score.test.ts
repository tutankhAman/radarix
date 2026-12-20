import { describe, expect, it } from "vitest";
import { score } from "../../src/evaluation/score";
import { examples } from "../../src/examples";

const packet = examples[0];
if (!packet) throw Error("Missing sample");
const answer = {
  case_id: "CW-001",
  decision: "eligible" as const,
  evidence: ["D1", "D3", "D5"],
};
const check = (evidence: string[]) =>
  score(packet, { ...answer, evidence }, "eligible", [answer.evidence]);
describe("published scoring", () => {
  it("matches the three worked examples", () => {
    expect(check(answer.evidence)).toBe(100);
    expect(check(["D1", "D3"])).toBe(88);
    expect(check(["D1", "D2", "D3", "D4", "D5"])).toBe(85);
  });
  it("invalidates empty, invented, repeated and excess evidence", () => {
    for (const ids of [
      [],
      ["x"],
      ["D1", "D1"],
      ["D1", "D2", "D3", "D4", "D5", "D6"],
    ])
      expect(check(ids)).toBe(0);
  });
  it("credits evidence independently and accepts alternate proofs", () => {
    expect(score(packet, answer, "ineligible", [["D1"], answer.evidence])).toBe(
      60,
    );
  });
});
