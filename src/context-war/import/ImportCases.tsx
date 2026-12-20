import {
  ArrowUpRight,
  CircleCheck,
  CircleHelp,
  CircleX,
  CloudUpload,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import intake from "../samples/commercial/meridian-batch.json";
import batch from "../samples/commercial/meridian-batch.json?url";
import kabir from "../samples/commercial/meridian-kabir.docx?url";
import leela from "../samples/commercial/meridian-leela.docx?url";
import policy from "../samples/commercial/meridian-policy.pdf?url";
import transcript from "../samples/commercial/meridian-register.docx?url";
import type { Packet } from "../types";
import { ReviewProgress } from "../ui/ReviewProgress";
import { type Draft, newId, prepare, suggest } from "./draft";
import { infer } from "./infer";
import {
  CaseIssue,
  nextId,
  parseJSON,
  readFiles,
  validateCases,
} from "./parse";
import { readPage } from "./read-page";
import { SuggestedQuestion } from "./SuggestedQuestion";
import { stages, step, type Workflow } from "./workflow";
import "./import.css";

type Props = {
  onImport: (packets: Packet[], flow: Workflow) => Promise<void>;
  onClose: () => void;
  initialPacket?: Packet;
  initialJSON?: string;
  initialFiles?: File[];
};
const blank = (): Draft => ({
  suggested: true,
  case_id: newId(),
  question: "",
  documents: [{ id: "D1", text: "" }],
});
const sampleJSON = JSON.stringify(intake[0], null, 2);
const sampleText =
  intake[0]?.documents.map((d) => `[${d.id}] ${d.text}`).join("\n\n") ?? "";
const samples = {
  nila: {
    name: "Nila Menon",
    outcome: "Eligible",
    icon: CircleCheck,
    url: transcript,
    file: "meridian-register.docx",
  },
  kabir: {
    name: "Kabir Das",
    outcome: "Ineligible",
    icon: CircleX,
    url: kabir,
    file: "meridian-kabir.docx",
  },
  leela: {
    name: "Leela Sen",
    outcome: "Insufficient information",
    icon: CircleHelp,
    url: leela,
    file: "meridian-leela.docx",
  },
};
type Sample = keyof typeof samples;
const methods = ["Upload files", "Paste JSON", "Manual"] as const;
type Method = (typeof methods)[number];
const download = (raw: string) =>
  `data:text/plain;charset=utf-8,${encodeURIComponent(raw)}`;

export function ImportCases({
  onImport,
  onClose,
  initialPacket,
  initialJSON,
  initialFiles,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const extra = useRef<HTMLInputElement>(null);
  const chooser = useRef<HTMLInputElement>(null);
  const [raw, setRaw] = useState(initialJSON ?? "");
  const [method, setMethod] = useState<Method>(
    initialJSON === undefined ? "Upload files" : "Paste JSON",
  );
  const [cases, setCases] = useState<Draft[]>(() =>
    initialPacket ? [{ ...initialPacket, case_id: newId() }] : [],
  );
  const [resume, setResume] = useState<Draft[]>([]);
  const [index, setIndex] = useState(0);
  const [manual, setManual] = useState(blank);
  const job = useRef<AbortController>(undefined);
  const [run, setRun] = useState<{
    stage: number;
    done: number;
    total: number;
    records: number;
    reading: boolean;
    page?: number;
  }>();
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [issue, warn] = useState("");
  const manualMode = method === "Manual";
  const current = manualMode ? manual : cases[index];
  const docs = current?.documents ?? [];
  const names = current?.suggested ? infer(docs) : undefined;
  const reviewing = !!current;
  const source =
    !manualMode &&
    current?.suggested &&
    !current.model &&
    names &&
    names.students.length < 2 &&
    names.drives.length < 2
      ? current.documents
      : undefined;
  useEffect(() => {
    if (!source) return;
    const job = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const documents = source
          .slice(0, 60)
          .map(({ id, text }) => ({ id, text: text.slice(0, 1000) }));
        const response = await fetch("/api/suggest-question", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ documents }),
          signal: AbortSignal.any([job.signal, AbortSignal.timeout(6500)]),
        });
        if (!response.ok) return;
        const { question } = await response.json();
        if (
          job.signal.aborted ||
          typeof question !== "string" ||
          !question.trim()
        )
          return;
        setCases((previous) =>
          previous.map((packet) =>
            packet.documents === source && packet.suggested
              ? { ...packet, model: true, question }
              : packet,
          ),
        );
      } catch {
        // Keep the local suggestion when offline or when the server cannot verify a question.
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      job.abort();
    };
  }, [source]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: Initial files are consumed once when the parent opens this dialog.
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    if (initialFiles?.length) files(initialFiles, !!initialPacket);
    return () => {
      job.current?.abort();
      element?.close();
    };
  }, []);
  function preview(values: Draft[]) {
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
  function update(patch: Partial<Draft>) {
    if (!current) return;
    const changed = { ...current, ...patch };
    const next =
      patch.documents || patch.student || patch.drive
        ? suggest(changed)
        : changed;
    if (manualMode) setManual(next);
    else setCases(cases.map((p, i) => (i === index ? next : p)));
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
      if (e instanceof CaseIssue && reviewing) {
        setIndex(e.index);
        requestAnimationFrame(() => {
          const field = body.current?.querySelector<HTMLElement>(
            `[data-field="${e.field}"]`,
          );
          field?.focus({ preventScroll: true });
          field?.scrollIntoView({ block: "center" });
        });
      }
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
  function files(list: FileList | File[] | Sample | "batch", append = false) {
    if (!list.length) return;
    const chosen = typeof list === "string" ? [] : Array.from(list);
    const total =
      typeof list === "string" ? (list === "batch" ? 1 : 2) : chosen.length;
    void attempt(async () => {
      const signal = job.current?.signal;
      if (!signal) return;
      let scans = 0;
      const show = (stage: number, done = 0, records = 0) =>
        setRun({ stage, done, total, records, reading: true });
      const flow = { signal, update: show };
      const values = await step(flow, 0, async () => {
        if (typeof list === "string") {
          const load = async (url: string, name: string) => {
            const response = await fetch(url, { signal });
            if (!response.ok)
              throw Error("Could not open the sample files. Try again.");
            return new File([await response.blob()], name);
          };
          if (list === "batch")
            chosen.push(await load(batch, "meridian-batch.json"));
          else
            chosen.push(
              ...(await Promise.all([
                load(policy, "policy.pdf"),
                load(samples[list].url, samples[list].file),
              ])),
            );
        }
        return readFiles(
          chosen,
          (done) => {
            signal.throwIfAborted();
            show(0, done);
          },
          (image, page) => {
            signal.throwIfAborted();
            setRun((previous) => (previous ? { ...previous, page } : previous));
            scans++;
            return readPage(image, signal);
          },
        );
      });
      const records = values.reduce((sum, p) => sum + p.documents.length, 0);
      await step(flow, 1, async () => {
        show(1, chosen.length, records);
        if (!records) throw Error("No records found.");
      });
      if (append) {
        if (chosen.some((f) => /\.json$/i.test(f.name)))
          throw Error("To import a JSON case, start a new review.");
        const existing = docs.filter((d) => d.text.trim() || docs.length > 1);
        const next = [...existing, ...values.flatMap((p) => p.documents)];

        update({ documents: next, scans: (current?.scans ?? 0) + scans });
      } else
        preview(
          values.map((p, i) => ({
            ...prepare(p),
            scans: i === values.length - 1 ? scans : 0,
          })),
        );
    });
  }
  function submit() {
    void attempt(async () => {
      const values: Draft[] = manualMode
        ? [manual]
        : reviewing
          ? cases
          : parseJSON(raw);
      if (!reviewing && values.some((p) => !p.question)) {
        preview(values.map(prepare));
        return;
      }
      const signal = job.current?.signal;
      if (!signal) return;
      const total = values.length;
      const flow = {
        signal,
        assistance: values.map((p) => ({
          scans: p.scans ?? 0,
          question: !!p.model,
        })),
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
              ? run.page
                ? `Reading scan · Page ${run.page}`
                : "Preparing your preview"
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
        <h2>
          {cases.length > 1
            ? `Review ${cases.length} cases`
            : cases.length
              ? "Check your case"
              : "New review"}
        </h2>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          disabled={busy}
        >
          <X size={18} aria-hidden="true" />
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
                accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp,.json"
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
                <CloudUpload size={25} aria-hidden="true" />
                <span>
                  Drop files here or <u>choose files</u>
                </span>
                <small>
                  PDF, Word, images, JSON, TXT, MD · 100 MB per file
                </small>
              </button>
              <div className="ri-guide">
                {resume.length > 0 && (
                  <button
                    type="button"
                    className="ri-resume"
                    onClick={() => preview(resume)}
                  >
                    Resume previous preview
                  </button>
                )}
                <div className="ri-line ri-examples">
                  <h3>Sample cases</h3>
                  <button type="button" onClick={() => files("batch")}>
                    Try 8 cases <ArrowUpRight size={15} aria-hidden="true" />
                  </button>
                </div>
                <div className="ri-samples">
                  {(Object.keys(samples) as Sample[]).map((key) => {
                    const { name, outcome, icon: Icon } = samples[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        className="ri-sample"
                        onClick={() => files(key)}
                      >
                        <span className={`ri-badge ri-${key}`}>
                          <Icon size={19} aria-hidden="true" />
                        </span>
                        <span className="ri-person">
                          {name}
                          <small>PDF + DOCX · 30 records</small>
                        </span>
                        <span className="ri-outcome">{outcome}</span>
                        <ArrowUpRight size={17} aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
                <details>
                  <summary>File formats and sample downloads</summary>
                  <p>
                    <strong>JSON</strong> · Upload a case, a batch of cases or a
                    list of records with id and text.
                  </p>
                  <p>
                    <strong>PDF, DOCX, JPG, PNG, WebP, TXT or MD</strong> ·
                    Build one case from several files. Each filename becomes a
                    record ID. For multiple records in one file, start each with
                    a label like [D1] or D2: on a new line. Scans are read
                    automatically.
                  </p>
                  <div className="ri-line">
                    <span>
                      Pair the{" "}
                      <a download="meridian-policy.pdf" href={policy}>
                        policy PDF
                      </a>{" "}
                      with one register
                    </span>
                    {Object.values(samples).map(({ file, url, name }) => (
                      <a key={file} download={file} href={url}>
                        {name.split(" ")[0]} DOCX ↓
                      </a>
                    ))}
                  </div>
                  <div className="ri-line">
                    <span>Cases</span>
                    <a download="meridian-batch.json" href={batch}>
                      Batch JSON ↓
                    </a>
                    <a download="meridian.json" href={download(sampleJSON)}>
                      JSON ↓
                    </a>
                    <a download="meridian.txt" href={download(sampleText)}>
                      TXT ↓
                    </a>
                  </div>
                </details>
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
              {!manualMode && cases.length > 1 && (
                <div className="ri-line">
                  <select
                    aria-label="Preview case"
                    value={index}
                    onChange={(e) => {
                      setIndex(Number(e.target.value));
                      warn("");
                    }}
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
                    onClick={() => preview(cases.filter((_, i) => i !== index))}
                  >
                    Remove case
                  </button>
                </div>
              )}
              {initialPacket && (
                <p>
                  Editing a copy of {initialPacket.case_id}. Evaluating it saves
                  a separate review.
                </p>
              )}
              {names &&
                (!current.question ||
                  names.students.length > 1 ||
                  names.drives.length > 1) && (
                  <div className="ri-suggestions">
                    {(["students", "drives"] as const).map((key) => {
                      const field = key === "students" ? "student" : "drive";
                      if (names[key].length < 2) return null;
                      return (
                        <div key={key} className="ri-picks">
                          <span>Choose a {field}</span>
                          {names[key].map((name) => (
                            <button
                              key={name}
                              type="button"
                              aria-pressed={current[field] === name}
                              onClick={() => update({ [field]: name })}
                            >
                              {name}
                            </button>
                          ))}
                        </div>
                      );
                    })}
                    {!current.question &&
                      names.students.length < 2 &&
                      names.drives.length < 2 && (
                        <p>
                          {names.students[0]
                            ? `Add the drive policy for ${names.students[0]} or type a question.`
                            : names.drives[0]
                              ? `Add a student record for ${names.drives[0]} or type a question.`
                              : "Add records or type a question."}
                        </p>
                      )}
                  </div>
                )}
              <div className="ri-fields">
                <label>
                  Case ID
                  <input
                    data-field="case_id"
                    value={current.case_id}
                    onChange={(e) => update({ case_id: e.target.value })}
                  />
                </label>
                <SuggestedQuestion
                  draft={current}
                  change={(question) =>
                    update({
                      question,
                      suggested: false,
                      model: !!current.model && current.question === question,
                    })
                  }
                />
              </div>
              <div className="ri-line">
                <h3>Records · {docs.length}</h3>
                <input
                  hidden
                  type="file"
                  multiple
                  ref={extra}
                  aria-label="Additional files"
                  accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => {
                    if (e.target.files) files(e.target.files, true);
                    e.target.value = "";
                  }}
                />
                <button type="button" onClick={() => extra.current?.click()}>
                  + Add files
                </button>
              </div>
              {docs.map((d, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: Keep controlled fields mounted while users type record IDs.
                <div className="ri-doc" key={i}>
                  <input
                    aria-label={`Record ID ${i + 1}`}
                    data-field={`documents.${i}.id`}
                    value={d.id}
                    placeholder="ID"
                    onChange={(e) => record(i, { id: e.target.value })}
                  />
                  <textarea
                    aria-label={`Record text ${i + 1}`}
                    data-field={`documents.${i}.text`}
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
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              ))}
              <button
                type="button"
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
      {(reviewing || method === "Paste JSON") && (
        <div className="ri-bottom ri-line">
          {cases.length > 0 ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (initialPacket) {
                  onClose();
                  return;
                }
                if (method === "Upload files") setResume(cases);
                if (method === "Paste JSON")
                  setRaw(
                    JSON.stringify(
                      cases.length === 1 ? cases[0] : cases,
                      ["case_id", "question", "documents", "id", "text"],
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
              onClick={() =>
                attempt(async () => preview(parseJSON(raw).map(prepare)))
              }
            >
              Preview
            </button>
          ) : (
            <span />
          )}
          <button
            className="ri-submit"
            type="button"
            disabled={busy}
            onClick={submit}
          >
            {busy ? "Evaluating…" : action}
          </button>
        </div>
      )}
    </dialog>
  );
}
