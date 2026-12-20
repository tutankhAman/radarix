import { useState } from "react";
import type { Snapshot } from "./report";

function Json({ value }: { value: string }) {
  const [label, set] = useState("Copy");
  return (
    <>
      <pre>{value}</pre>
      <button
        type="button"
        onClick={() =>
          Promise.resolve()
            .then(() => navigator.clipboard.writeText(value))
            .then(
              () => set("Copied"),
              () => set("Select the text to copy"),
            )
        }
      >
        {label}
      </button>
    </>
  );
}
const pretty = (value: unknown) => JSON.stringify(value, null, 2);

export function ApiExample({
  snapshot: { packet, result },
}: {
  snapshot: Snapshot;
}) {
  return (
    <>
      <b>POST /api/context-war</b>
      <p>Send the packet as application/json. No sign-in required.</p>
      <h3>Response</h3>
      <Json
        value={pretty({
          case_id: result.case_id,
          decision: result.decision,
          evidence: result.evidence,
        })}
      />
      <h3>Request</h3>
      <Json value={pretty(packet)} />
    </>
  );
}
