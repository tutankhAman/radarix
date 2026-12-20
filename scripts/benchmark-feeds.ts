import { A, B } from "../fixtures/morning-five";
import { main as merge } from "../workflows/nodes/merge";
import { main as normalize } from "../workflows/nodes/normalize";

const batches = [
  {
    feed: "A" as const,
    rows: Array.from({ length: 500 }, (_, i) => ({
      ...A.jobs[0],
      id: `A-${i}`,
      role: `R-${i}`,
      url: `https://example.org/jobs/${i}?utm_medium=email`,
    })),
  },
  {
    feed: "B" as const,
    rows: Array.from({ length: 500 }, (_, i) => ({
      ...B.listings[0],
      key: `B-${i}`,
      posting: `R-${i}`,
      link: `https://community.example/jobs/${i}`,
    })),
  },
];
function sample() {
  const start = performance.now();
  const result = merge(normalize({ batches }));
  const ms = performance.now() - start;
  if (
    result.inputCount !== 1000 ||
    result.distinctCount !== 500 ||
    result.merged.length !== 500
  )
    throw Error("Benchmark lost rows");
  return ms;
}
for (let i = 0; i < 5; i++) sample();
const times = Array.from({ length: 30 }, sample).sort((a, b) => a - b);
const p95 = times[Math.ceil(times.length * 0.95) - 1];
console.log({ samples: times.length, rows: 1000, p95 });
if (p95 === undefined || p95 > 150) throw Error("Feed p95 above 150 ms");
