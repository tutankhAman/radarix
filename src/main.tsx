import { type SubmitEvent, useState } from "react";
import { createRoot } from "react-dom/client";
import { z } from "zod";
import { fixture } from "../workflows/nodes/echo";
import "./style.css";

const progress = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("started"), id: z.uuid() }),
  z.object({
    kind: z.literal("step"),
    index: z.int(),
    status: z.enum(["started", "completed"]),
  }),
  z.object({
    kind: z.literal("completed"),
    outputs: z.object({
      caseId: z.literal(fixture.caseId),
      ids: z
        .array(z.string())
        .refine((ids) => JSON.stringify(ids) === JSON.stringify(fixture.ids)),
    }),
  }),
]);
async function probe(token: string, update: (message: string) => void) {
  const requestId = crypto.randomUUID();
  const res = await fetch("/api/runs", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ caseId: fixture.caseId, requestId }),
    signal: AbortSignal.timeout(23000),
  });
  if (res.status === 401) return "Access denied. Check the probe token.";
  if (res.status === 429) return "Too many checks. Try again in a minute.";
  if (!res.ok || !res.body)
    return "Workflow unavailable. Check the server configuration.";
  if (res.headers.get("x-request-id") !== requestId) throw Error();
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "",
    id = "",
    complete = false;
  while (true) {
    const { value, done } = await reader.read();
    if (done) {
      if (!complete || buffer) throw Error();
      return `Verified all five IDs · Run ${id}`;
    }
    const lines = (buffer + value).split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const event = progress.parse(JSON.parse(line));
      if (complete) throw Error();
      if (event.kind === "started") {
        if (id) throw Error();
        id = event.id;
        update("Workflow started…");
      } else if (!id) throw Error();
      else if (event.kind === "step")
        update(`Step ${event.index} ${event.status}`);
      else complete = true;
    }
  }
}
function App() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Waiting for a check");
  async function run(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const token = String(new FormData(e.currentTarget).get("token"));
    e.currentTarget.reset();
    setBusy(true);
    setMessage("Contacting Xpectrum…");
    try {
      setMessage(await probe(token, setMessage));
    } catch {
      setMessage("Check interrupted. Inspect run history before retrying.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main>
      <header>
        <b>◉　Opportunity Radar</b>
        <span>Workflow check</span>
      </header>
      <section>
        <div>
          <small>Synthetic case　/　01</small>
          <h1>Morning check</h1>
          <p>
            Send the case ID to Xpectrum and verify that all five synthetic
            source IDs come back in order.
          </p>
        </div>
        <div className="radar" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
        </div>
      </section>
      <article>
        <h2>Expected response</h2>
        <ol>
          {fixture.ids.map((id) => (
            <li key={id}>{id}</li>
          ))}
        </ol>
        <form onSubmit={run}>
          <label htmlFor="token">Access token</label>
          <input
            id="token"
            type="password"
            name="token"
            placeholder="Private probe token"
            autoComplete="off"
            required
            disabled={busy}
          />
          <button type="submit" disabled={busy}>
            {busy ? "Checking…" : "Run check →"}
          </button>
        </form>
        <output aria-live="polite">{message}</output>
      </article>
      <footer>morning-five　 /　 No student data</footer>
    </main>
  );
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
