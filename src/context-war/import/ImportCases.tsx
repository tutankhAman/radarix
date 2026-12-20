import { useLayoutEffect, useRef, useState } from "react";
import { examples } from "../examples";
import type { Packet } from "../types";
import { nextId, parseJSON, readFiles, validateCases } from "./parse";
import "./import.css";

type Props = {
  onImport: (packets: Packet[]) => Promise<void>;
  onClose: () => void;
  initialJSON?: string;
  initialFiles?: File[];
};
const blank = (): Packet => ({
  case_id: "CW-NEW",
  question: "",
  documents: [{ id: "D1", text: "" }],
});
const sampleJSON = JSON.stringify(examples[0], null, 2);
const sampleText =
  examples[0]?.documents.map((d) => `[${d.id}] ${d.text}`).join("\n\n") ?? "";
const methods = ["Upload files", "Paste JSON", "Manual"] as const;
type Method = (typeof methods)[number];
const download = (raw: string) =>
  `data:text/plain;charset=utf-8,${encodeURIComponent(raw)}`;

export function ImportCases({
  onImport,
  onClose,
  initialJSON,
  initialFiles,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const chooser = useRef<HTMLInputElement>(null);
  const [raw, setRaw] = useState(initialJSON ?? "");
  const [method, setMethod] = useState<Method>(
    initialJSON === undefined ? "Upload files" : "Paste JSON",
  );
  const [cases, setCases] = useState<Packet[]>([]);
  const [index, setIndex] = useState(0);
  const [manual, setManual] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [issue, warn] = useState("");
  const manualMode = method === "Manual";
  const current = manualMode ? manual : cases[index];
  const docs = current?.documents ?? [];
  const reviewing = !!current;
  // biome-ignore lint/correctness/useExhaustiveDependencies: Initial files are consumed once when the parent opens this dialog.
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    if (initialFiles?.length) files(initialFiles);
    return () => element?.close();
  }, []);
  function preview(values: Packet[]) {
    setCases(values);
    setIndex(
      Math.max(
        0,
        values.findIndex((p) => !p.question),
      ),
    );
    warn("");
    body.current?.scrollTo(0, 0);
  }
  function update(patch: Partial<Packet>) {
    if (manualMode) setManual({ ...manual, ...patch });
    else setCases(cases.map((p, i) => (i === index ? { ...p, ...patch } : p)));
    warn("");
  }
  function record(i: number, patch: Partial<Packet["documents"][number]>) {
    update({
      documents: docs.map((d, j) => (i === j ? { ...d, ...patch } : d)),
    });
  }
  async function attempt(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    warn("");
    try {
      await action();
    } catch (e) {
      warn(
        e instanceof Error
          ? e.message
          : "Unable to finish the review. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  function files(list: FileList | File[]) {
    if (!list.length) return;
    const chosen = Array.from(list);
    void attempt(async () => preview(await readFiles(chosen)));
  }
  function submit() {
    void attempt(async () => {
      const values = manualMode ? [manual] : reviewing ? cases : parseJSON(raw);
      await onImport(validateCases(values));
      onClose();
    });
  }
  const action =
    cases.length > 1 ? `Evaluate ${cases.length} cases` : "Evaluate case";
  return (
    <dialog
      className="ri"
      aria-label="New review"
      ref={dialog}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="ri-line ri-title">
        <h2>New review</h2>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          disabled={busy}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            <path
              d="M4 4l12 12M16 4L4 16"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
      <div className="ri-body" ref={body}>
        <fieldset disabled={busy}>
          {!cases.length && (
            <div className="ri-options">
              {methods.map((m) => (
                <button
                  type="button"
                  key={m}
                  aria-pressed={m === method}
                  onClick={() => {
                    setMethod(m);
                    warn("");
                  }}
                >
                  {m}
                </button>
              ))}
            </div>
          )}
          {!reviewing && method === "Upload files" && (
            <>
              <input
                ref={chooser}
                type="file"
                multiple
                aria-label="Review files"
                accept=".txt,.md,.json"
                hidden
                onChange={(e) => {
                  if (e.target.files) files(e.target.files);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                className="ri-target"
                aria-label="Choose files"
                data-drag={drag}
                onClick={() => chooser.current?.click()}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDrag(true);
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDrag(false);
                  files(event.dataTransfer.files);
                }}
              >
                <svg
                  width="36"
                  height="36"
                  viewBox="0 0 32 32"
                  aria-hidden="true"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                >
                  <path d="M5 19v5q0 3 3 3h16q3 0 3-3v-5M16 20V4m-6 6 6-6 6 6" />
                </svg>
                <span>
                  Drop files here or <u>choose files</u>
                </span>
                <small>JSON, TXT or MD · 3 MB total</small>
              </button>
              <div className="ri-guide">
                <p>
                  <strong>JSON</strong> · Upload one case or an array of cases.
                </p>
                <p>
                  <strong>TXT or MD</strong> · Build one case from several
                  files. Each filename becomes a record ID. For multiple records
                  in one file, start each with a label like [D1] or D2: on a new
                  line.
                </p>
                <div className="ri-line">
                  <span>Sample files</span>
                  <a download="asha.json" href={download(sampleJSON)}>
                    JSON ↓
                  </a>
                  <a download="asha.txt" href={download(sampleText)}>
                    TXT ↓
                  </a>
                </div>
              </div>
            </>
          )}
          {!reviewing && method === "Paste JSON" && (
            <>
              <label>
                Case JSON
                <textarea
                  rows={10}
                  spellCheck={false}
                  placeholder='{"case_id":"…","question":"…","documents":[…]}'
                  value={raw}
                  onChange={(e) => {
                    setRaw(e.target.value);
                    warn("");
                  }}
                />
              </label>
              <div className="ri-line">
                <p>Paste one case or an array of cases.</p>
                {!raw.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setRaw(sampleJSON);
                      warn("");
                    }}
                  >
                    Use sample
                  </button>
                )}
              </div>
            </>
          )}
          {current && (
            <>
              {!manualMode && (
                <div className="ri-line">
                  {cases.length > 1 ? (
                    <>
                      <select
                        aria-label="Preview case"
                        value={index}
                        onChange={(e) => setIndex(Number(e.target.value))}
                      >
                        {cases.map((p, i) => (
                          // biome-ignore lint/suspicious/noArrayIndexKey: Labels are editable and may temporarily have identical IDs.
                          <option key={i} value={i}>
                            {i + 1} of {cases.length} · {p.case_id}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="ri-remove"
                        onClick={() =>
                          preview(cases.filter((_, i) => i !== index))
                        }
                      >
                        Remove case
                      </button>
                    </>
                  ) : (
                    <h3>Preview and edit</h3>
                  )}
                </div>
              )}
              <div className="ri-fields">
                <label>
                  Case ID
                  <input
                    value={current.case_id}
                    onChange={(e) => update({ case_id: e.target.value })}
                  />
                </label>
                <label>
                  Question
                  <input
                    value={current.question}
                    placeholder="Does Asha qualify for the Nexa drive?"
                    onChange={(e) => update({ question: e.target.value })}
                  />
                </label>
              </div>
              <h3>Records · {docs.length}</h3>
              {docs.map((d, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: Keep controlled fields mounted while users type record IDs.
                <div className="ri-doc" key={i}>
                  <input
                    aria-label={`Record ID ${i + 1}`}
                    value={d.id}
                    placeholder="ID"
                    onChange={(e) => record(i, { id: e.target.value })}
                  />
                  <textarea
                    aria-label={`Record text ${i + 1}`}
                    value={d.text}
                    rows={2}
                    placeholder="Paste a policy or student record"
                    onChange={(e) => record(i, { text: e.target.value })}
                  />
                  <button
                    type="button"
                    className="ri-remove"
                    aria-label={`Remove record ${i + 1}`}
                    disabled={docs.length === 1}
                    onClick={() =>
                      update({ documents: docs.filter((_, j) => j !== i) })
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
              <button
                type="button"
                disabled={docs.length >= 100}
                onClick={() =>
                  update({
                    documents: [...docs, { id: nextId(docs), text: "" }],
                  })
                }
              >
                + Add record
              </button>
            </>
          )}
        </fieldset>
      </div>
      {issue && <div role="alert">{issue}</div>}
      <p className="ri-notice">
        Use fictional records only. Ambiguous cases may be sent to Meta.
      </p>
      <div className="ri-bottom ri-line">
        {cases.length > 0 ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (method === "Paste JSON")
                setRaw(
                  JSON.stringify(
                    cases.length === 1 ? cases[0] : cases,
                    null,
                    2,
                  ),
                );
              preview([]);
            }}
          >
            Back
          </button>
        ) : !reviewing && method === "Paste JSON" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => attempt(async () => preview(parseJSON(raw)))}
          >
            Preview
          </button>
        ) : (
          <p>Up to 30 cases · 512 KB each</p>
        )}
        {reviewing || method === "Paste JSON" ? (
          <button
            className="ri-submit"
            type="button"
            disabled={busy}
            onClick={submit}
          >
            {busy ? "Evaluating…" : action}
          </button>
        ) : (
          <span role="status">{busy ? "Reading files…" : "3 MB total"}</span>
        )}
      </div>
    </dialog>
  );
}
