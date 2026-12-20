import { mkdirSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { validateRun } from "../src/routes/api/radar/validate";
import { cases } from "../tests/oracle";
import { evaluateCase } from "./decision-run";

if (process.argv[2] !== "--live")
  throw Error("Explicit --live required for 12 paid workflow calls");
const key = z.string().min(32).parse(process.env.RADAR_API_KEY);
mkdirSync("artifacts/evaluation", { recursive: true });
const sequence = [
  ...Array<string>(4).fill("morning-five"),
  ...cases.map((c) => c.caseId),
];
const timings: number[] = [];
const ids = new Set<string>();
for (const [index, caseId] of sequence.entries()) {
  const { result } = await evaluateCase(caseId);
  const start = performance.now();
  const response = await fetch("https://cloud.xpectrum.dev/v1/runs", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(25000),
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      variables: { caseId },
      stream: false,
      user: "sprout-release",
    }),
  });
  if (!response.ok) throw Error(`Workflow HTTP ${response.status}`);
  const data: unknown = await response.json();
  const elapsedMs = Math.round(performance.now() - start);
  if (elapsedMs > 25000) throw Error(`Time budget exceeded for ${caseId}`);
  const verified = validateRun(data, caseId);
  const expected = {
    ...result,
    feedErrors: result.feedErrors.map(({ feed }) => ({
      feed,
      kind: "transport",
      retries: 1,
      message: "Source unavailable after one retry",
    })),
    runId: verified.runId,
  };
  if (!isDeepStrictEqual(verified, expected) || ids.has(verified.runId))
    throw Error(`Unexpected result for ${caseId}`);
  ids.add(verified.runId);
  if (caseId === "morning-five") timings.push(elapsedMs);
  const { elapsed_seconds, tokens } = z
    .object({ elapsed_seconds: z.number().nonnegative(), tokens: z.literal(0) })
    .parse(data);
  const record = {
    caseId,
    id: verified.runId,
    elapsedMs,
    serviceMs: Math.round(elapsed_seconds * 1000),
    tokens,
    status: verified.status,
  };
  console.log(JSON.stringify(record));
  if (index >= 4)
    writeFileSync(
      `artifacts/evaluation/published-${caseId}.json`,
      JSON.stringify(verified, null, 2),
    );
}
const median = timings.sort((a, b) => a - b)[2];
if (!median || median > 12000)
  throw Error("Rehearsal exceeded the time budget");
