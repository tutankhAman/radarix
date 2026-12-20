import { type SubmitEvent, useState } from "react";
import { createRoot } from "react-dom/client";
import { fixture } from "../workflows/nodes/echo";
import { progress } from "./progress";
import "./style.css";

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
    <main className="mx-auto w-[90%] max-w-[760px] text-[#172724]">
      <header className="flex items-center justify-between border-b border-[#c9d4ce] py-6 text-xs sm:text-sm">
        <b className="text-[#006556]">◉　Opportunity Radar</b>
        <span className="text-[#50625c]">Workflow check</span>
      </header>
      <section className="flex items-center justify-between py-[clamp(32px,7vw,74px)]">
        <div>
          <small className="font-mono text-xs uppercase tracking-widest text-[#006556]">
            Synthetic case　/　01
          </small>
          <h1 className="my-[18px] font-serif text-[clamp(40px,7vw,74px)] leading-none tracking-[-0.055em]">
            Morning check
          </h1>
          <p className="max-w-[420px] text-[#50625c]">
            Send the case ID to Xpectrum and verify that all five synthetic
            source IDs come back in order.
          </p>
        </div>
        <div
          className="relative hidden size-[190px] rounded-full border border-teal-700/25 bg-[repeating-radial-gradient(circle,#00655640_0_1px,transparent_2px_26px),conic-gradient(from_15deg,#00655633,transparent_100deg)] min-[701px]:block"
          aria-hidden="true"
        >
          <i className="absolute size-2 rounded-full bg-[#006556] left-[28%] top-[30%]" />
          <i className="absolute size-2 rounded-full bg-[#006556] left-[62%] top-[19%]" />
          <i className="absolute size-2 rounded-full bg-[#006556] left-[79%] top-[41%]" />
          <i className="absolute size-2 rounded-full bg-[#006556] left-[48%] top-[48%]" />
          <i className="absolute size-2 rounded-full bg-[#006556] left-[39%] top-[78%]" />
        </div>
      </section>
      <article className="rounded-[18px] border border-[#d7ded8] bg-white p-[clamp(18px,4vw,36px)]">
        <h2 className="text-[15px] font-semibold">Expected response</h2>
        <ol className="mt-3.5 mb-7 flex gap-1.5">
          {fixture.ids.map((id) => (
            <li
              className="flex-1 rounded-md bg-[#eef5f0] py-4 text-center font-mono text-[clamp(12px,2vw,16px)] text-[#005548]"
              key={id}
            >
              {id}
            </li>
          ))}
        </ol>
        <form
          className="grid gap-2.5 min-[701px]:grid-cols-[1fr_auto]"
          onSubmit={run}
        >
          <label
            className="col-span-full text-[15px] font-semibold"
            htmlFor="token"
          >
            Access token
          </label>
          <input
            className="min-w-0 rounded-lg border border-[#697d75] px-4 py-3 placeholder:text-[#50625c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            id="token"
            type="password"
            name="token"
            placeholder="Private probe token"
            autoComplete="off"
            required
            disabled={busy}
          />
          <button
            className="cursor-pointer rounded-lg bg-[#006556] px-4 py-3 font-semibold text-white hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait"
            type="submit"
            disabled={busy}
          >
            {busy ? "Checking…" : "Run check →"}
          </button>
        </form>
        <output
          className="mt-5 block text-sm wrap-anywhere text-[#50625c]"
          aria-live="polite"
        >
          {message}
        </output>
      </article>
      <footer className="my-6 font-mono text-xs uppercase tracking-widest text-[#50625c]">
        morning-five　 /　 No student data
      </footer>
    </main>
  );
}
const root = document.getElementById("root");
if (root) {
  const app = createRoot(root);
  if (location.pathname === "/discover") {
    document.title = "Sprout · Live discovery";
    import("./discovery/ui")
      .then(({ DiscoveryPage }) => app.render(<DiscoveryPage />))
      .catch(() =>
        app.render(<p>Could not load live discovery. Refresh to try again.</p>),
      );
  } else if (location.pathname !== "/probe") {
    document.title = "Sprout · Opportunity Radar";
    import("./archive/Archive")
      .then(({ Archive }) => app.render(<Archive />))
      .catch(() =>
        app.render(
          <p className="max-w-[420px] text-[#50625c]">
            Could not load the archive. Refresh to try again.
          </p>,
        ),
      );
  } else app.render(<App />);
}
