import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { cases } from "../tests/oracle";
import { evaluateCase } from "./decision-run";
import { report } from "./rubric-report";

const folder = "artifacts/evaluation";
mkdirSync(folder, { recursive: true });
const path = `${folder}/tests.json`;
rmSync(path, { force: true });
const run = spawnSync(
  "node_modules/.bin/vitest",
  [
    "run",
    "tests/rubric",
    "--coverage",
    "--coverage.include=workflows/nodes/{deadline,eligibility,score,rank,review,digest,output,instant,policy}.ts",
    "--coverage.reportsDirectory=artifacts/coverage",
    "--coverage.thresholds.branches=100",
    "--reporter=verbose",
    "--reporter=json",
    `--outputFile.json=${path}`,
  ],
  { stdio: "inherit" },
);
if (run.error) throw run.error;
const schema = z.object({
  testResults: z.array(
    z.object({
      assertionResults: z.array(
        z.object({ title: z.string(), status: z.string() }),
      ),
    }),
  ),
});
const data = schema.parse(JSON.parse(readFileSync(path, "utf8")));
const result = report(data.testResults.flatMap((t) => t.assertionResults));
writeFileSync(`${folder}/rubric.json`, JSON.stringify(result, null, 2));
console.table(
  Object.entries(result.groups).map(([check, c]) => ({
    check,
    passed: c.passed.length,
    applicable: c.applicable,
    failed: c.failed.length,
  })),
);
console.info(result.scope, result.subtotal, "/ 70");
if (
  run.status !== 0 ||
  result.untested.length ||
  Object.values(result.groups).some((g) => g.failed.length)
)
  throw Error("Incomplete synthetic checks");
for (const { caseId } of cases) {
  const { calls, result: output } = await evaluateCase(caseId);
  writeFileSync(
    `${folder}/${caseId}.json`,
    JSON.stringify(
      { mode: "synthetic", modelStubCalls: calls, ...output },
      null,
      2,
    ),
  );
}
