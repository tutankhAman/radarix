import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, test } from "vitest";
import { evaluateCase } from "../../scripts/decision-run";
import worker from "../../src/worker";
import manifest from "../../workflows/manifest.json";
import type { main as output } from "../../workflows/nodes/output";
import { cases } from "../oracle";

type NodeName =
  | "context"
  | "health"
  | "normalize"
  | "merge"
  | "deadline"
  | "eligibility"
  | "review"
  | "score"
  | "rank"
  | "digest"
  | "outageResult"
  | "output";
function invoke(name: NodeName, input: unknown) {
  const node = manifest[name];
  const js = readFileSync(`artifacts/${name}.js`, "utf8");
  expect(createHash("sha256").update(js).digest("hex")).toBe(node.sha256);
  const result = runInNewContext(
    `${js}main(input)`,
    { input: JSON.parse(JSON.stringify(input)), URL },
    { timeout: 1000 },
  );
  expect(Object.keys(result).sort()).toEqual([...node.output].sort());
  return result;
}
async function request(url: string) {
  const response = await worker.fetch(new Request(url), {});
  if (!response.ok) return { status: 0, body: "sprout-request-exhausted" };
  return { status: response.status, body: await response.text() };
}
test.each(cases)("compiled decision path · $caseId", async (expected) => {
  const { caseId } = expected;
  const { urlA, urlB, profileId, referenceTime } = invoke("context", {
    caseId,
  });
  const a = await request(urlA),
    b = await request(urlB);
  const { status, batches, feedErrors } = invoke("health", {
    statusA: a.status,
    statusB: b.status,
    bodyA: a.body,
    bodyB: b.body,
  });
  for (const batch of batches) batch.rows.reverse();
  const { rows } = invoke("normalize", { batches: batches.reverse() });
  const { records, merged, inputCount } = invoke("merge", { rows });
  const { dated } = invoke("deadline", { records, referenceTime });
  const { decisions } = invoke("eligibility", { dated, profileId });
  const { eligible, questions } = invoke("review", { decisions });
  expect(questions).toHaveLength(expected.held.length);
  const { shortlist } = invoke(
    "rank",
    invoke("score", { decisions: eligible }),
  );
  const reply = "";
  const { result }: ReturnType<typeof output> = invoke("output", {
    caseId,
    status,
    decisions,
    feedErrors,
    rows,
    inputCount,
    merged,
    shortlist,
    reply,
  });
  expect(result.shortlist.map((r) => [r.sourceId, r.fitScore])).toEqual(
    expected.scores,
  );
  expect(
    Object.fromEntries(
      result.omissions.map((row) => [row.sourceId, row.reasonCode]),
    ),
  ).toEqual(expected.reasons);
  expect(result.reviewQueue.map((r) => r.sourceId)).toEqual(expected.held);
  expect(result.records.map((r) => r.key).sort()).toEqual(expected.keys);
  expect(result.feedErrors.map((e) => e.feed)).toEqual(expected.errors);
  expect(result.digest).toBe(
    invoke("digest", { shortlist, status, reply }).digest,
  );
  const local = await evaluateCase(caseId);
  expect(result).toEqual({
    ...local.result,
    feedErrors: expected.errors.map((feed) => ({
      feed,
      kind: "transport",
      retries: 1,
      message: "Source unavailable after one retry",
    })),
  });
  if (status === "unavailable") {
    expect(invoke("outageResult", { caseId, status, feedErrors })).toEqual({
      result,
    });
    expect(() =>
      invoke("outageResult", { caseId, status: "complete", feedErrors: [] }),
    ).toThrow("Expected full outage");
  }
});

test("draft routes use pinned bundles and end with a single result", () => {
  for (const route of [
    manifest.paths.decisions,
    manifest.paths.empty,
    manifest.paths.decisionOutage,
  ]) {
    for (const id of route) expect(Object.hasOwn(manifest, id)).toBe(true);
    expect(route).not.toContain("brief");
    expect(route).not.toContain("digest");
  }
  expect(manifest.paths.decisionOutage.slice(-2)).toEqual([
    "outageResult",
    "outageEnd",
  ]);
  expect(manifest.paths.empty.slice(-2)).toEqual(["emptyOutput", "emptyEnd"]);
  expect(manifest.paths.decisions.slice(-2)).toEqual(["output", "end"]);
  expect(manifest.emptyOutput.sha256).toBe(manifest.output.sha256);
  for (const node of [manifest.end, manifest.emptyEnd, manifest.outageEnd]) {
    expect(node.output).toEqual(["result"]);
  }
});
