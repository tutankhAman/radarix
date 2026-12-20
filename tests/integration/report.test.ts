import { expect, test } from "vitest";
import { intake } from "../../scripts/samples/records";
import { analyze } from "../../src/analyze";
import { formatReport } from "../../src/review/report";
import type { Packet } from "../../src/types";

async function report(packet: Packet) {
  const result = await analyze(packet, "", true);
  if (!result) throw Error("Expected a verified review");
  return formatReport({ packet, result });
}

test("Nila's report uses the original transcript after removing the correction", async () => {
  const nila = intake[0];
  if (!nila) throw Error("Missing Meridian sample");
  const corrected = await report(nila);
  const original = await report({
    ...nila,
    documents: nila.documents.filter(({ id }) => id !== "R4"),
  });
  expect(corrected).toContain("\nEligible\n");
  expect(corrected).toContain("\n[R4] ");
  expect(corrected).not.toContain("\n[R3] ");
  expect(original).toContain("\nIneligible\n");
  expect(original).toContain("\n[R3] ");
  expect(original).not.toContain("\n[R4] ");
});
