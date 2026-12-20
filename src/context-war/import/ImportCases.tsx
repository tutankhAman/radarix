import { X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Packet } from "../types";
import { ReviewProgress } from "../ui/ReviewProgress";
import { DraftEditor } from "./DraftEditor";
import { type Draft, newId, prepare, suggest } from "./draft";
import { FilePicker } from "./FilePicker";
import { infer } from "./infer";
import { CaseIssue, parseJSON, readFiles, validateCases } from "./parse";
import { readPage } from "./read-page";
import { loadSample, type Sample, sampleJSON } from "./samples";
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
const methods = ["Upload files", "Paste JSON", "Manual"] as const;
type Method = (typeof methods)[number];
export function ImportCases({
  onImport,
  onClose,
  initialPacket,
  initialJSON,
  initialFiles,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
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
    const selection = typeof list === "string" ? list : Array.from(list);
    const total =
      typeof selection === "string"
        ? selection === "batch"
          ? 1
          : 2
        : selection.length;
    void attempt(async () => {
      const signal = job.current?.signal;
      if (!signal) return;
      let scans = 0;
      const show = (stage: number, done = 0, records = 0) =>
        setRun({ stage, done, total, records, reading: true });
      const flow = { signal, update: show };
      const values = await step(flow, 0, async () => {
        const chosen =
          typeof selection === "string"
            ? await loadSample(selection, signal)
            : selection;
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
        show(1, total, records);
        if (!records) throw Error("No records found.");
      });
      if (append) {
        if (
          typeof selection === "string"
            ? selection === "batch"
            : selection.some((f) => /\.json$/i.test(f.name))
        )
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
            <FilePicker
              files={files}
              onResume={resume.length ? () => preview(resume) : undefined}
            />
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
              <DraftEditor
                current={current}
                names={names}
                update={update}
                addFiles={(list) => files(list, true)}
              />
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
