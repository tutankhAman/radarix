import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { evaluateCase } from "../../scripts/decision-run";
import worker from "../../src/worker";
import manifest from "../../workflows/manifest.json";
import { main as bind } from "../../workflows/nodes/context";
import { cases } from "../oracle";

test("lock published nodes, expanded campus feeds and all decisions", async () => {
  const unchanged = createHash("sha256");
  const digest = createHash("sha256").update(JSON.stringify(manifest));
  for (const [name, node] of Object.entries(manifest))
    if (
      name !== "emptyOutput" &&
      typeof node === "object" &&
      node &&
      "sha256" in node
    )
      digest.update(readFileSync(`artifacts/${name}.js`));
  for (const id of [
    ...cases.map((c) => c.caseId),
    "review-2027",
    "review-2028",
  ]) {
    for (const url of [bind({ caseId: id }).urlA, bind({ caseId: id }).urlB]) {
      const response = await worker.fetch(new Request(url), {});
      const feed = JSON.stringify([
        url,
        response.status,
        await response.text(),
      ]);
      digest.update(feed);
      if (id !== "multiple-match") unchanged.update(feed);
    }
    const decision = JSON.stringify(await evaluateCase(id));
    digest.update(decision);
    if (id !== "multiple-match") unchanged.update(decision);
  }
  // Independent pre-expansion baseline from 3a5f2fb for all nine unchanged cases.
  expect(unchanged.digest("hex")).toBe(
    "fdbb3959e00eb5e7ff69ab4c820880b1836544c9eb0d4018d711a925bf91659e",
  );
  expect(digest.digest("hex")).toBe(
    "040714c8b9333f7177b633eb377a9de164f970d1b671f162defa156424703cb1",
  );
});
test("live discovery cannot select a synthetic case", () =>
  expect(() => bind({ caseId: "live" })).toThrow("Unknown synthetic scenario"));
