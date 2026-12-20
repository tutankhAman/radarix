import { useEffect, useRef, useState } from "react";
import type { Packet } from "../types";
import { generate, quotas } from "./generate";
import { type Measurement, measure, stable, stats } from "./measure";
import "./evaluation.css";

type Result = Measurement & { reversed: Measurement; consistent: boolean };
type Props = { onOpen: (packet: Packet) => void };

const categories = Object.keys(quotas) as (keyof typeof quotas)[];
const outcome = (decision: string) =>
  decision === "insufficient_info" ? "insufficient information" : decision;
function actual(row: Measurement) {
  return row.answer
    ? `${outcome(row.answer.decision)} · ${row.answer.evidence.join(", ")}`
    : row.error;
}
function missed(row: Result) {
  return row.total < 100 || !row.consistent;
}

export function Evaluation({ onOpen }: Props) {
  const [rows, setRows] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [round, setRound] = useState(0);
  const run = useRef<AbortController | null>(null);
  useEffect(() => () => run.current?.abort(), []);
  const total = stats(rows);
  const size = categories.length * 2;
  const consistent = rows.filter((r) => r.consistent).length;
  async function evaluate() {
    if (run.current) return;
    const job = new AbortController();
    run.current = job;
    setRows([]);
    setBusy(true);
    const trials = generate();
    const post = (packet: Packet) =>
      fetch("/api/context-war", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(packet),
        signal: AbortSignal.any([job.signal, AbortSignal.timeout(8000)]),
      });
    try {
      for (const category of categories) {
        const cases = trials.filter((t) => t.category === category);
        const offset = 2 * ((round + 1) % (cases.length / 2));
        for (const trial of cases.slice(offset, offset + 2)) {
          if (job.signal.aborted) return;
          const row = await measure(trial, post);
          if (job.signal.aborted) return;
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
          if (job.signal.aborted) return;
          setRows((prev) => [
            ...prev,
            { ...row, reversed, consistent: stable(row, reversed) },
          ]);
        }
      }
      setRound((r) => r + 1);
    } finally {
      run.current = null;
      setBusy(false);
    }
  }
  const complete = total.n === size;
  return (
    <div className="rx-eval">
      <div className="re-card re-heading">
        <h1>Evaluation</h1>
        <p>
          Test the live endpoint with 18 fictional cases. Each pair changes one
          record to flip the expected decision. We also reverse each packet to
          check that the same evidence holds up.
        </p>
        <div className="re-controls">
          {busy ? (
            <button
              type="button"
              className="secondary"
              onClick={() => run.current?.abort()}
            >
              Stop evaluation
            </button>
          ) : (
            <button type="button" className="primary" onClick={evaluate}>
              {complete ? "Run next sample" : "Run evaluation"}
            </button>
          )}
          <span role="status">
            {busy
              ? `${total.n} of ${size} cases checked`
              : complete
                ? `Sample ${round} complete`
                : rows.length
                  ? `Stopped at ${total.n} of ${size}`
                  : "30 records per case · 36 requests"}
          </span>
        </div>
        {busy && (
          <progress aria-label="Cases checked" max={size} value={total.n} />
        )}
      </div>
      {rows.length > 0 && (
        <dl className="re-card re-summary">
          <div>
            <dt>Mean score</dt>
            <dd>
              {total.total.toFixed(1)}
              <span> / 100</span>
            </dd>
          </div>
          <div>
            <dt>Correct decisions</dt>
            <dd>
              {total.correct}
              <span> / {total.n}</span>
            </dd>
          </div>
          <div>
            <dt>Mean evidence</dt>
            <dd>
              {total.evidence.toFixed(1)}
              <span> / 60</span>
            </dd>
          </div>
          <div>
            <dt>Correct flips</dt>
            <dd>
              {total.flips}
              <span> / {total.pairs}</span>
            </dd>
          </div>
          <div>
            <dt>Stable on reversal</dt>
            <dd>
              {consistent}
              <span> / {total.n}</span>
            </dd>
          </div>
          <div>
            <dt>Invalid responses</dt>
            <dd>{total.invalid}</dd>
          </div>
          <div>
            <dt>95th percentile</dt>
            <dd>
              {total.p95ms.toFixed(0)}
              <span> ms</span>
            </dd>
          </div>
          <div>
            <dt>Perfect scores</dt>
            <dd>
              {total.perfect}
              <span> / {total.n}</span>
            </dd>
          </div>
        </dl>
      )}
      <div className="re-card">
        <h2>Case families</h2>
        <p>
          {rows.length
            ? "Open a row to compare predictions with the expected proof."
            : "Each run samples one pair per family from 1,000 generated cases."}
        </p>
        <div className="re-list">
          {categories.map((category) => {
            const group = rows.filter((r) => r.category === category);
            const result = stats(group);
            const warn = group.some(missed);
            if (!group.length)
              return (
                <div className="re-wait" key={category}>
                  <b>{category}</b>
                  {!busy && (
                    <span className="re-scale" aria-hidden="true">
                      <i style={{ width: `${quotas[category] / 2}%` }} />
                    </span>
                  )}
                  <span>{busy ? "Queued" : `${quotas[category]} cases`}</span>
                </div>
              );
            return (
              <details key={category} className={warn ? "re-warn" : ""}>
                <summary>
                  <span>{category}</span>
                  <span className="re-scale" aria-hidden="true">
                    <i style={{ width: `${result.total}%` }} />
                  </span>
                  <span>
                    {warn ? "Review · " : ""}
                    {result.total.toFixed(1)} / 100
                  </span>
                </summary>
                <p>
                  {result.correct}/{result.n} decisions correct ·{" "}
                  {result.evidence.toFixed(1)}/60 evidence
                </p>
                {group.map((row) => (
                  <div className="re-trial" key={row.packet.case_id}>
                    <strong>
                      {row.packet.case_id} · {row.total.toFixed(1)} points ·{" "}
                      {row.elapsed.toFixed(0)} ms
                    </strong>
                    <p>
                      Expected {outcome(row.decision)} ·{" "}
                      {row.alternatives.map((a) => a.join(", ")).join(" or ")}
                    </p>
                    <p>Received {actual(row)}</p>
                    {!row.consistent && (
                      <p>Reversed packet returned {actual(row.reversed)}</p>
                    )}
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy}
                      onClick={() => onOpen(row.packet)}
                    >
                      Open case
                    </button>
                  </div>
                ))}
              </details>
            );
          })}
        </div>
        <small>
          These are generated practice cases. The live score uses the original
          requests only. Decisions earn 40 points and evidence earns up to 60. A
          correct flip requires both decisions to match. Timing includes the
          network. Run <code>bun scripts/benchmark-context.ts</code> locally for
          all 1,000 cases.
        </small>
      </div>
    </div>
  );
}
