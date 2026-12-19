import { readFileSync } from "node:fs";
import { z } from "zod";
import { type Attempt, measure, passes } from "../src/measurement";
import { fixture } from "../workflows/nodes/echo";

const token = z
  .string()
  .min(32)
  .parse(JSON.parse(readFileSync("private/preview.json", "utf8")).PROBE_TOKEN);
async function attempt(): Promise<Attempt> {
  const requestId = crypto.randomUUID();
  const start = performance.now();
  const response = await fetch(
    "https://sprout-radar-probe.tutankhaman.workers.dev/api/runs",
    {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(23000),
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ requestId, caseId: fixture.caseId }),
    },
  );
  if (!response.ok || response.headers.get("x-request-id") !== requestId) {
    console.error("No usable probe response", response.status);
    return { kind: "failed" };
  }
  const text = await response.text();
  return measure(text, Math.ceil(performance.now() - start));
}

const results: Attempt[] = [];
for (let i = 0; i < 3; i++) {
  const result = await attempt().catch((): Attempt => ({ kind: "failed" }));
  results.push(result);
  console.info(JSON.stringify(result));
}
if (!passes(results))
  throw Error("Preview failed the two-of-three latency check");
