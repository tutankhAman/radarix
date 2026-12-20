import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, test } from "vitest";
import { A, B } from "../../fixtures/morning-five";
import manifest from "../../workflows/manifest.json";
import { main as context } from "../../workflows/nodes/context";
import { main as health } from "../../workflows/nodes/health";
import { main as merge } from "../../workflows/nodes/merge";
import { main as normalize } from "../../workflows/nodes/normalize";
import { main as retry } from "../../workflows/nodes/retry";

function check<T>(
  name: "context" | "retry" | "health" | "merge" | "normalize",
  input: T,
  fn: (input: T) => unknown,
) {
  const code = readFileSync(`artifacts/${name}.js`, "utf8");
  const node = manifest[name];
  expect(createHash("sha256").update(code).digest("hex")).toBe(node.sha256);
  const result = runInNewContext(
    `${code}main(input)`,
    { input, URL },
    { timeout: 1000 },
  );
  expect(result).toEqual(fn(input));
  expect(Object.keys(result).sort()).toEqual([...node.output].sort());
}
test("pinned feed functions match their TypeScript and declared canvas outputs", () => {
  check("retry", { status: 503 }, retry);
  check("context", { caseId: "morning-five" }, context);
  const input = {
    bodyA: JSON.stringify(A),
    bodyB: JSON.stringify(B),
    statusA: 200,
    statusB: 200,
  };
  check("health", input, health);
  check("health", { ...input, statusB: 503 }, health);
  const { batches } = health(input);
  check("normalize", { batches }, normalize);
  check("merge", normalize({ batches }), merge);
});
