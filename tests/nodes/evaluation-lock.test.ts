import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { evaluateCase } from "../../scripts/decision-run";
import worker from "../../src/worker";
import manifest from "../../workflows/manifest.json";
import { main as bind } from "../../workflows/nodes/context";
import { cases } from "../oracle";

test("preserve published evaluation nodes, feeds and decisions from 8683e77", async () => {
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
      digest.update(
        JSON.stringify([url, response.status, await response.text()]),
      );
    }
    digest.update(JSON.stringify(await evaluateCase(id)));
  }
  expect(digest.digest("hex")).toBe(
    "4d99d6ca92ffffa62a6867f04c6218e808612c9c468e1d5b90f1a99f2fe5c15e",
  );
});
test("live discovery cannot select a synthetic case", () =>
  expect(() => bind({ caseId: "live" })).toThrow("Unknown synthetic scenario"));
