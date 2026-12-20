import { ArrowLeftRight, FilePlus2 } from "lucide-react";
import type { ReactNode } from "react";
import type { Packet } from "../types";
import { type Snapshot, verdict } from "./report";
import { Sensitivity } from "./Sensitivity";

export type Scenario = { snapshot: Snapshot; label: string; key: number };

export function Comparison({
  original,
  current,
}: {
  original: Snapshot;
  current: Snapshot;
}) {
  const unchanged =
    original.result.evidence.length === current.result.evidence.length &&
    current.result.evidence.every((key) =>
      original.result.evidence.includes(key),
    );
  return (
    <section className="compare">
      <header>
        <b>Original</b>
        {verdict[original.result.decision]} ·{" "}
        {original.result.evidence.join(", ")}
      </header>
      <p>
        {original.result.decision === current.result.decision
          ? "Same decision"
          : "Decision changed"}{" "}
        · {unchanged ? "Same citations" : "Citations changed"}
      </p>
      {current.packet.documents
        .filter((d) => !original.packet.documents.some((o) => o.id === d.id))
        .map((d) => (
          <p key={d.id}>
            <b>{d.id}</b> <ins>{d.text}</ins>
          </p>
        ))}
      {original.packet.documents.map(({ id, text }) => {
        const updated = current.packet.documents.find((d) => d.id === id);
        if (updated?.text === text) return null;
        return (
          <p key={id}>
            <b>{id}</b> <del>{text}</del> {updated && <ins>{updated.text}</ins>}
          </p>
        );
      })}
      {original.result.evidence
        .filter((id) => !current.result.evidence.includes(id))
        .map((id) => (
          <b key={id}>Dropped {id} </b>
        ))}
      {current.result.evidence
        .filter((id) => !original.result.evidence.includes(id))
        .map((id) => (
          <b key={id}>Added {id} </b>
        ))}
    </section>
  );
}

export function ScenarioLab({
  original,
  current,
  history,
  busy,
  reveal,
  run,
  add,
  guidance,
}: {
  original: Snapshot;
  current: Snapshot;
  history: Scenario[];
  busy: boolean;
  reveal: (snapshot: Snapshot) => void;
  run: (packet: Packet, label: string) => void;
  add: () => void;
  guidance: ReactNode;
}) {
  const { packet, result } = current;
  const docs = packet.documents;
  return (
    <div className="rp-columns">
      <div className="rp-stack">
        <section className="rp-card">
          <h2>Test a different outcome</h2>
          <p>
            Start from the displayed review. Changes stay in this session and
            leave the original intact.
          </p>
          <div className="actions">
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={add}
            >
              <FilePlus2 size={17} />
              Add record
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy || docs.length < 2}
              onClick={() =>
                run(
                  { ...packet, documents: docs.toReversed() },
                  "Reversed record order",
                )
              }
            >
              <ArrowLeftRight size={17} />
              Reverse order
            </button>
          </div>
        </section>
        {guidance}
        {!!result.audit?.length && (
          <section className="rp-card">
            <h2>Evidence checks</h2>
            <Sensitivity result={result} />
          </section>
        )}
      </div>
      <section className="rp-card">
        <h2>Scenario history</h2>
        <p>Compare the last 12 runs with the original.</p>
        <button
          aria-pressed={current === original}
          className="rp-entry"
          type="button"
          disabled={busy}
          onClick={() => reveal(original)}
        >
          <b>Original · {verdict[original.result.decision]}</b>
          <span>{original.result.evidence.join(", ")}</span>
        </button>
        {history.length === 0 && <p>Run a change to see it here.</p>}
        {history.map((item) => (
          <button
            key={item.key}
            type="button"
            className="rp-entry"
            aria-pressed={item.snapshot === current}
            disabled={busy}
            onClick={() => reveal(item.snapshot)}
          >
            <b>
              {item.key}. {item.label}
            </b>
            <span>
              {verdict[item.snapshot.result.decision]} ·{" "}
              {item.snapshot.result.evidence.join(", ")}
            </span>
          </button>
        ))}
      </section>
    </div>
  );
}
