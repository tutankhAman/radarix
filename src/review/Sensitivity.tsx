import type { Review } from "../types";
import { verdict } from "./report";

export function Sensitivity({ result }: { result: Review }) {
  if (!result.audit?.length) return null;
  return (
    <details className="audit">
      <summary>Test evidence</summary>
      <p>
        Remove one citation at a time and check the remaining packet, including
        records outside this proof.
      </p>
      {result.audit.map(({ id, decision, evidence, summary }) => {
        const added = evidence.filter((key) => !result.evidence.includes(key));
        return (
          <div key={id}>
            <header>
              <strong>Without {id}</strong>
              <span>
                {decision === result.decision ? "Unchanged · " : ""}
                {verdict[decision]}
              </span>
            </header>
            <p>{summary}</p>
            {added.length > 0 && (
              <small>
                {decision === result.decision
                  ? "Replacement evidence"
                  : "New evidence"}{" "}
                · {added.join(", ")}
              </small>
            )}
          </div>
        );
      })}
    </details>
  );
}
