import { A, B } from "../../fixtures/morning-five";
import { main as bind } from "../../workflows/nodes/context";
import { main as date } from "../../workflows/nodes/deadline";
import { main as check } from "../../workflows/nodes/eligibility";
import { main as merge } from "../../workflows/nodes/merge";
import { main as normalize } from "../../workflows/nodes/normalize";
import { main as rank } from "../../workflows/nodes/rank";
import { main as score } from "../../workflows/nodes/score";
export function sample() {
  const context = bind({ caseId: "morning-five" });
  const { rows } = normalize({
    batches: [
      { feed: "A", rows: A.jobs },
      { feed: "B", rows: B.listings },
    ],
  });
  const merged = merge({ rows: structuredClone(rows) });
  const { decisions } = check({
    ...date({ ...merged, ...context }),
    ...context,
  });
  const { shortlist } = rank(score({ decisions }));
  return {
    ...context,
    rows,
    decisions,
    shortlist,
    merged: merged.merged,
    inputCount: merged.inputCount,
    feedErrors: [],
    status: "complete" as const,
    reply: "",
  };
}
export function shortlistFor() {
  return sample().shortlist;
}
