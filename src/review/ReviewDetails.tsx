import { ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { reviewMethod, type Snapshot } from "./report";
import { Sensitivity } from "./Sensitivity";

export function ReviewDetails({
  snapshot,
  guidance,
  inspect,
  openRecords,
}: {
  snapshot: Snapshot;
  guidance: ReactNode;
  inspect: (id: string) => void;
  openRecords: () => void;
}) {
  const { packet, result } = snapshot;
  const docs = packet.documents;
  function citations(ids: string[]) {
    return ids.map((key) => (
      <button
        type="button"
        className="chip"
        key={key}
        onClick={(event) => {
          event.currentTarget.focus();
          inspect(key);
        }}
      >
        {key}
      </button>
    ));
  }

  return (
    <div className="rp-columns">
      <div className="rp-stack">
        <section className="checks rp-card">
          <header>
            <h2>Requirements</h2>
          </header>
          {result.checks.map(({ label, status, detail, ids }) => (
            <div className="row" key={label}>
              <span
                className={`symbol ${status}`}
                aria-label={status}
                role="img"
              >
                <Icon
                  name={
                    status === "pass"
                      ? "check"
                      : status === "fail"
                        ? "fail"
                        : "query"
                  }
                />
              </span>
              <div>
                <b>{label}</b>
                <p>{detail}</p>
              </div>
              <div className="chips">{citations(ids)}</div>
            </div>
          ))}
        </section>

        {guidance}
        {result.verification && (
          <div className="rp-card rp-check">
            <ShieldCheck size={21} />
            <div>
              <b>
                {result.verification.valid
                  ? "Proof checks passed"
                  : "Review the evidence"}
              </b>
              <p>
                {result.verification.messages.join(" ") ||
                  "Citations and quoted passages match the supplied records."}
              </p>
              <p>{reviewMethod(snapshot)}</p>
            </div>
          </div>
        )}
      </div>
      <section className="rp-card">
        <header>
          <h2>
            Evidence{" "}
            <small>
              {result.evidence.length} of {docs.length} records
            </small>
          </h2>
          <button
            type="button"
            onClick={(event) => {
              event.currentTarget.focus();
              openRecords();
            }}
          >
            <Icon name="search" />
            All records
          </button>
        </header>
        {result.evidence.map((key) => (
          <button
            type="button"
            className="record"
            key={key}
            onClick={(event) => {
              event.currentTarget.focus();
              inspect(key);
            }}
          >
            <span className="chip">{key}</span>
            <span>{docs.find((d) => d.id === key)?.text}</span>
            <Icon name="arrow" />
          </button>
        ))}
        <Sensitivity result={result} />
      </section>
    </div>
  );
}
