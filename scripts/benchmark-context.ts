import { generate, quotas } from "../src/context-war/evaluation/generate";
import {
  type Measurement,
  measure,
  stable,
  stats,
} from "../src/context-war/evaluation/measure";
import type { Packet } from "../src/context-war/types";
import worker from "../src/context-war/worker";

const post = (packet: Packet) =>
  worker.fetch(
    new Request("https://local.invalid/api/context-war", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(packet),
    }),
  );
const results: Measurement[] = [];
let unchanged = 0;
for (const trial of generate()) {
  const row = await measure(trial, post);
  const reversed = await measure(
    {
      ...trial,
      packet: {
        ...trial.packet,
        documents: [...trial.packet.documents].reverse(),
      },
    },
    post,
  );
  if (stable(row, reversed)) unchanged++;
  results.push(row);
}
const summary = stats(results);
console.log(
  "Generated pairs · local Worker handler, no network · points out of 100, evidence out of 60",
);
console.table(
  Object.keys(quotas).map((category) => ({
    category,
    ...stats(results.filter((r) => r.category === category)),
  })),
);
console.log({ ...summary, unchangedOnReversal: unchanged });
if (process.argv.includes("--failures"))
  for (const row of results.filter((r) => r.total !== 100))
    console.log(
      JSON.stringify({
        category: row.category,
        case_id: row.packet.case_id,
        expected: row.decision,
        alternatives: row.alternatives,
        actual: row.answer ?? row.error,
      }),
    );
if (summary.invalid || unchanged !== results.length) process.exitCode = 1;
