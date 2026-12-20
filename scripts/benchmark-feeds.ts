import { A, B } from "../fixtures/morning-five";
import { main as bind } from "../workflows/nodes/context";
import { main as deadline } from "../workflows/nodes/deadline";
import { main as eligibility } from "../workflows/nodes/eligibility";
import { main as health } from "../workflows/nodes/health";
import { main as merge } from "../workflows/nodes/merge";
import { main as normalize } from "../workflows/nodes/normalize";
import { main as output } from "../workflows/nodes/output";
import { main as rank } from "../workflows/nodes/rank";
import { main as review } from "../workflows/nodes/review";
import { main as score } from "../workflows/nodes/score";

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
const snapshots = {
  statusA: 200,
  statusB: 200,
  bodyA: JSON.stringify({ jobs: batches[0]?.rows }),
  bodyB: JSON.stringify({ listings: batches[1]?.rows }),
};
function sample(full: boolean) {
  const start = performance.now();
  const { rows } = normalize({
    batches: full ? health(snapshots).batches : batches,
  });
  const result = merge({ rows });
  if (full) {
    const context = bind({ caseId: "morning-five" });
    const { decisions } = eligibility({
      ...deadline({ ...result, ...context }),
      ...context,
    });
    const { eligible } = review({ decisions });
    const { shortlist } = rank(score({ decisions: eligible }));
    const assembled = output({
      ...result,
      rows,
      caseId: context.caseId,
      decisions,
      shortlist,
      status: "complete",
      feedErrors: [],
    });
    if (
      assembled.result.records.length !== 1000 ||
      assembled.result.shortlist.length !== 500
    )
      throw Error("Missing terminal decisions");
  }
  const ms = performance.now() - start;
  if (
    result.inputCount !== 1000 ||
    result.distinctCount !== 500 ||
    result.merged.length !== 500
  )
    throw Error("Benchmark lost rows");
  return ms;
}
for (const full of [false, true]) {
  for (let i = 0; i < 5; i++) sample(full);
  const times = Array.from({ length: 30 }, () => sample(full)).sort(
    (a, b) => a - b,
  );
  const p95 = times[Math.ceil(times.length * 0.95) - 1];
  const limit = full ? 300 : 150;
  console.log({
    stage: full ? "all rules" : "feed processing",
    samples: times.length,
    rows: 1000,
    p95,
    limit,
  });
  if (p95 === undefined || p95 > limit) throw Error(`p95 above ${limit} ms`);
}
