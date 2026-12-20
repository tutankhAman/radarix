import { useLayoutEffect, useRef, useState } from "react";
import { examples } from "../examples";
import policy from "../samples/policy.pdf?url";
import transcript from "../samples/transcript.docx?url";
import type { Packet } from "../types";
import { ReviewProgress } from "../ui/ReviewProgress";
import { nextId, parseJSON, readFiles, validateCases } from "./parse";
import { stages, step, type Workflow } from "./workflow";
import "./import.css";

type Props = {
  onImport: (packets: Packet[], flow: Workflow) => Promise<void>;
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
  const job = useRef<AbortController>(undefined);
  const [run, setRun] = useState<{
    stage: number;
    done: number;
    total: number;
    records: number;
    reading: boolean;
  }>();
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
    return () => {
      job.current?.abort();
      element?.close();
    };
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
    const controller = new AbortController();
    job.current = controller;
    setBusy(true);
    warn("");
    try {
      await action();
    } catch (e) {
      if (controller.signal.aborted) return;
      warn(
        e instanceof Error
          ? e.message
          : "Unable to finish the review. Check your connection and try again.",
      );
    } finally {
      if (job.current === controller) {
        setRun(undefined);
        setBusy(false);
      }
    }
  }
  function files(list: FileList | File[]) {
    if (!list.length) return;
    const chosen = Array.from(list);
    void attempt(async () => {
      const signal = job.current?.signal;
      if (!signal) return;
      const show = (stage: number, done = 0, records = 0) =>
        setRun({ stage, done, total: chosen.length, records, reading: true });
      const flow = { signal, update: show };
      const values = await step(flow, 0, () =>
        readFiles(chosen, (done) => {
          signal.throwIfAborted();
          show(0, done);
        }),
      );
      const records = values.reduce((sum, p) => sum + p.documents.length, 0);
      await step(flow, 1, async () => {
        show(1, chosen.length, records);
        if (!records) throw Error("No records found.");
      });
      preview(values);
    });
  }
  function submit() {
    void attempt(async () => {
      const values = manualMode ? [manual] : reviewing ? cases : parseJSON(raw);
      const signal = job.current?.signal;
      if (!signal) return;
      const total = values.length;
      const flow = {
        signal,
        update: (stage: number, done = stage > 1 ? total : 0) => {
          if (!signal.aborted)
            setRun({
              stage,
              done,
              total,
              reading: false,
              records: values.reduce(
                (sum, p) => sum + (p?.documents?.length ?? 0),
                0,
              ),
            });
        },
      };
      const packets = await step(flow, 0, async () => validateCases(values));
      await onImport(packets, flow);
      signal.throwIfAborted();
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
      {run && (
        <ReviewProgress
          title={run.reading ? "Reading your files" : "Preparing your review"}
          subtitle={
            run.reading
              ? "Local extraction · Preview before sending"
              : "Campus placement · Eligibility review"
          }
          steps={
            run.reading
              ? ["Extracting text", "Organizing records", "Preview and edit"]
              : stages
          }
          current={run.stage}
          counts={[
            [
              run.reading ? "Files read" : "Cases checked",
              `${run.done} / ${run.total}`,
            ],
            ["Records", run.records ? String(run.records) : "—"],
          ]}
          onCancel={
            !run.reading && run.stage === 3
              ? undefined
              : () => {
                  job.current?.abort();
                  setRun(undefined);
                  setBusy(false);
                }
          }
        />
      )}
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
                accept=".pdf,.docx,.txt,.md,.json"
                hidden
                onChange={(e) => {
                  if (e.target.files) files(e.target.files);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                className="ri-target"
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
                <small>PDF, DOCX, JSON, TXT or MD · 15 MB total</small>
              </button>
              <div className="ri-guide">
                <p>
                  <strong>JSON</strong> · Upload one case or an array of cases.
                </p>
                <p>
                  <strong>PDF, DOCX, TXT or MD</strong> · Build one case from
                  several files. Each filename becomes a record ID. For multiple
                  records in one file, start each with a label like [D1] or D2:
                  on a new line. Use selectable text. Scanned images need OCR
                  first.
                </p>
                <div className="ri-line">
                  <span>Sample pair</span>
                  <a download="policy.pdf" href={policy}>
                    Policy PDF ↓
                  </a>
                  <a download="transcript.docx" href={transcript}>
                    Transcript DOCX ↓
                  </a>
                </div>
                <div className="ri-line">
                  <span>Full example</span>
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
          <span role="status">
            {busy ? "Reading files…" : "3 MB extracted text"}
          </span>
        )}
      </div>
    </dialog>
  );
}
