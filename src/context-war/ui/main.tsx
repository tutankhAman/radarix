import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import { Brand } from "../../Brand";
import type { Packet, Review } from "../types";
import "./style.css";

const sampleTitle: Record<string, string> = {
  "CW-001": "Draft vs. final policy",
  "CW-002": "Official correction",
  "CW-003": "Conflicting grades",
};
const verdict = {
  eligible: "Eligible",
  ineligible: "Ineligible",
  insufficient_info: "Insufficient information",
};
const glyph = {
  check: "M5 12l4 4L19 6",
  fail: "M6 6l12 12M6 18L18 6",
  query: "M8 8a4 4 0 1 1 6 3.5Q12 13 12 15M12 19h.01",
  edit: "M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  code: "M7 6l-6 6 6 6m10-12 6 6-6 6M14 4l-4 16",
  plus: "M4 12h16M12 4v16",
  file: "M5 2h9l5 5v15H5zM13 2v6h6M9 12h6M9 16h5",
  search: "M17 10a7 7 0 1 1-14 0a7 7 0 1 1 14 0M15 15l6 6",
};
function Icon({ name }: { name: keyof typeof glyph }) {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={glyph[name]} />
    </svg>
  );
}
function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <header>
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close} type="button">
          <Icon name="fail" />
        </button>
      </header>
      {children}
    </dialog>
  );
}
function Highlight({ text, quote }: { text: string; quote: string }) {
  const i = text.indexOf(quote);
  return i < 0 || !quote ? (
    text
  ) : (
    <>
      {text.slice(0, i)}
      <mark>{quote}</mark>
      {text.slice(i + quote.length)}
    </>
  );
}
function Json({ value }: { value: string }) {
  const [label, set] = useState("Copy");
  return (
    <>
      <pre>{value}</pre>
      <button
        type="button"
        onClick={() =>
          navigator.clipboard.writeText(value).then(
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
type Snapshot = { packet: Packet; result: Review };
function Comparison({
  original,
  current,
}: {
  original: Snapshot;
  current: Snapshot;
}) {
  return (
    <section className="compare">
      <header>
        <b>Original</b>
        {verdict[original.result.decision]} ·{" "}
        {original.result.evidence.join(", ")}
      </header>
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
function Sensitivity({ result }: { result: Review }) {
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
const pretty = (value: unknown) => JSON.stringify(value, null, 2);
type Panel =
  "Paste JSON" | "Change one fact" | "API" | "Case records" | "Source record";
function App() {
  const [samples, setSamples] = useState<Packet[]>([]);
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [original, setOriginal] = useState<Snapshot>();
  const [panel, show] = useState<Panel>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [raw, setRaw] = useState("");
  const [id, select] = useState("");
  const [search, setSearch] = useState("");
  const [draft, edit] = useState("");
  const [retryPacket, setRetryPacket] = useState<Packet>();
  const [fromList, setFromList] = useState(false);
  const selectedRecord = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!fromList) return;
    if (panel === "Case records") selectedRecord.current?.focus();
    if (panel === "Source record") back.current?.focus();
  }, [panel, fromList]);
  const pending = useRef<AbortController>(undefined);
  const { packet, result } = snapshot ?? {};
  function close() {
    pending.current?.abort();
    setBusy(false);
    setError("");
    show(undefined);
  }
  async function run(input?: Packet, replay = false) {
    pending.current?.abort();
    setRetryPacket(input);
    const controller = new AbortController();
    pending.current = controller;
    const signal = controller.signal;
    setBusy(true);
    setError("");
    try {
      let packet = input;
      if (!packet) {
        const response = await fetch("/api/examples", { signal });
        if (!response.ok) throw Error("Could not load sample cases.");
        const cases: Packet[] = await response.json();
        setSamples(cases);
        packet = cases[0];
      }
      if (!packet) throw Error("No cases available.");
      const response = await fetch("/api/context-war?explain=1", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(packet),
        signal,
      });
      const value = await response.json();
      if (!response.ok)
        throw Error(value.error || "Unable to review this case.");
      if (signal.aborted) return;
      const next = { packet, result: value };
      if (!replay) setOriginal(next);
      setSnapshot(next);
      show(undefined);
      window.scrollTo(0, 0);
    } catch (e) {
      if (!signal.aborted)
        setError(
          e instanceof Error ? e.message : "Could not evaluate this case.",
        );
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: Start once when the workspace opens.
  useEffect(() => {
    void run();
    return () => pending.current?.abort();
  }, []);
  function paste() {
    let input: Packet;
    try {
      input = JSON.parse(raw);
    } catch {
      setError("Check the JSON syntax, including quotes and commas.");
      return;
    }
    if (!input?.case_id || !input.question || !Array.isArray(input.documents)) {
      setError("Include case_id, question and a documents array.");
      return;
    }
    const ids = new Set<string>();
    for (const [i, d] of input.documents.entries()) {
      if (!d?.id || !d.text) {
        setError(`Record ${i + 1} needs an id and text.`);
        return;
      }
      if (ids.has(d.id)) {
        setError(`Duplicate record ID at record ${i + 1}: ${d.id}`);
        return;
      }
      ids.add(d.id);
    }
    void run(input);
  }
  const docs = packet?.documents ?? [];
  const matches = docs.filter((d) =>
    `${d.id} ${d.text}`.toLowerCase().includes(search.toLowerCase()),
  );
  const source = docs.find((d) => d.id === id);
  const info = result?.records.find((d) => d.id === id);
  const lower = docs.find(
    (d) => d.id === "D3" && d.text === "Official transcript, Asha: CGPA 7.2.",
  );
  function target(next: string) {
    select(next);
    edit(docs.find((d) => d.id === next)?.text ?? "");
  }
  function inspect(next: string) {
    setFromList(panel === "Case records");
    target(next);
    show("Source record");
  }
  function change(next: string) {
    target(next);
    show("Change one fact");
  }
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
  const custom = samples.indexOf(original?.packet as Packet);
  const comparison = original && snapshot && snapshot !== original;
  return (
    <div className="workspace">
      <aside>
        <div className="brand">
          <Brand />
        </div>
        <div className="samples">
          <span className="label">Sample cases</span>
          <nav aria-label="Sample cases">
            {samples.map((item, i) => (
              <button
                type="button"
                key={item.case_id}
                aria-current={i === custom ? "true" : undefined}
                onClick={() => run(item)}
              >
                <span className="number">{i + 1}</span>
                <span>
                  <strong>{sampleTitle[item.case_id] ?? item.case_id}</strong>
                  <small>
                    {item.case_id} · {item.documents.length} records
                  </small>
                </span>
              </button>
            ))}
          </nav>
          <select
            aria-label="Choose a case"
            value={custom}
            onChange={(e) => run(samples[Number(e.target.value)])}
          >
            {custom < 0 && (
              <option value="-1">{packet?.case_id ?? "Choose a case"}</option>
            )}
            {samples.map((item, i) => (
              <option key={item.case_id} value={i}>
                {sampleTitle[item.case_id] ?? item.case_id} ·{" "}
                {item.documents.length} records
              </option>
            ))}
          </select>
        </div>
        <button
          className="secondary paste"
          disabled={busy}
          type="button"
          onClick={() => {
            setRaw(packet ? pretty(packet) : "");
            show("Paste JSON");
          }}
        >
          <Icon name="plus" />
          Paste JSON
        </button>
        <p className="foot">Context War · Fictional records</p>
      </aside>
      <main>
        <header className="top">
          <span className="label">
            Placement review {packet && <> / {packet.case_id}</>}
          </span>
          <button
            type="button"
            disabled={!result || busy}
            onClick={() => show("API")}
          >
            <Icon name="code" />
            API
          </button>
        </header>
        {!panel && busy && <p role="status">Reviewing records…</p>}
        {!panel && error && (
          <div role="alert">
            {error}{" "}
            <button type="button" onClick={() => run(retryPacket)}>
              Retry
            </button>
          </div>
        )}
        {result && packet && (
          <>
            <h1>{packet.question}</h1>
            <section
              aria-live="polite"
              className={`verdict ${result.decision}`}
            >
              <header>
                <span className="symbol">
                  <Icon
                    name={
                      result.decision === "eligible"
                        ? "check"
                        : result.decision === "ineligible"
                          ? "fail"
                          : "query"
                    }
                  />
                </span>
                <h2 data-testid="verdict">{verdict[result.decision]}</h2>
              </header>
              <p>{result.summary}</p>
              {comparison && (
                <Comparison original={original} current={snapshot} />
              )}
              <div className="actions">
                <button
                  disabled={busy}
                  className="primary"
                  type="button"
                  onClick={() => change(lower?.id ?? result.evidence[0] ?? "")}
                >
                  <Icon name="edit" />
                  Change one fact
                </button>
                {comparison && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setSnapshot(original)}
                  >
                    Reset
                  </button>
                )}
              </div>
            </section>
            <section className="checks">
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
            <section>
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
                    setFromList(false);
                    setSearch("");
                    show("Case records");
                  }}
                >
                  <Icon name="search" />
                  All records
                </button>
              </header>
              {result.evidence.map((key) => (
                <button
                  aria-label={`Inspect ${key}`}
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
          </>
        )}
      </main>
      {panel && (
        <Dialog title={panel} close={close}>
          {panel === "Paste JSON" && (
            <>
              <label>
                Case JSON
                <textarea
                  spellCheck={false}
                  rows={13}
                  value={raw}
                  onChange={(e) => setRaw(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={paste}
              >
                Evaluate case
              </button>
            </>
          )}
          {panel === "API" && result && (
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
          )}
          {panel === "Case records" && (
            <>
              <input
                type="search"
                aria-label="Search records"
                placeholder="Search by ID or text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {!matches.length && (
                <p role="status">
                  No matches. Try a different record ID or phrase.
                </p>
              )}
              {matches.map((d) => (
                <button
                  className="record"
                  key={d.id}
                  ref={d.id === id ? selectedRecord : null}
                  type="button"
                  onClick={() => inspect(d.id)}
                >
                  <span className="chip">{d.id}</span>
                  <span>
                    {d.text}
                    <small>
                      {result?.evidence.includes(d.id)
                        ? "Cited"
                        : result?.records.find((r) => r.id === d.id)?.reason}
                    </small>
                  </span>
                  <Icon name="arrow" />
                </button>
              ))}
            </>
          )}
          {panel === "Source record" && source && (
            <>
              {fromList && (
                <button
                  ref={back}
                  type="button"
                  onClick={() => show("Case records")}
                >
                  Back to records
                </button>
              )}
              <span className="label">
                {id} · {result?.evidence.includes(id) ? "Cited" : "Not cited"}
              </span>
              <blockquote>
                <Highlight
                  text={source.text}
                  quote={info?.quote ?? source.text}
                />
              </blockquote>
              <p>{info?.reason}</p>
              <button
                type="button"
                className="secondary"
                onClick={() => change(id)}
              >
                Edit record
              </button>
            </>
          )}
          {panel === "Change one fact" && packet && (
            <>
              <p>The current verdict stays unchanged until you run again.</p>
              {lower && (
                <button
                  className="secondary"
                  type="button"
                  onClick={() => {
                    select(lower.id);
                    edit(lower.text.replace("7.2", "6.9"));
                  }}
                >
                  Lower CGPA to 6.9
                </button>
              )}
              <label>
                Record
                <select value={id} onChange={(e) => target(e.target.value)}>
                  {docs.map((d) => (
                    <option key={d.id}>{d.id}</option>
                  ))}
                </select>
              </label>
              <label>
                Record text
                <textarea
                  value={draft}
                  rows={4}
                  onChange={(e) => edit(e.target.value)}
                />
              </label>
              <div className="actions">
                <button
                  type="button"
                  disabled={busy || !draft.trim() || draft === source?.text}
                  className="primary"
                  onClick={() =>
                    run(
                      {
                        ...packet,
                        documents: docs.map((d) =>
                          d.id === id ? { id, text: draft } : d,
                        ),
                      },
                      true,
                    )
                  }
                >
                  Run again
                </button>
                <button
                  type="button"
                  disabled={busy || docs.length < 2}
                  onClick={() =>
                    run(
                      { ...packet, documents: docs.filter((d) => d.id !== id) },
                      true,
                    )
                  }
                >
                  Run without {id}
                </button>
              </div>
            </>
          )}
          {busy && <p role="status">Reviewing records…</p>}
          {error && <p role="alert">{error}</p>}
        </Dialog>
      )}
    </div>
  );
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
