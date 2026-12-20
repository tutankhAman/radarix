import { Trash2 } from "lucide-react";
import { useRef } from "react";
import type { Draft } from "./draft";
import type { infer } from "./infer";
import { nextId } from "./parse";
import { SuggestedQuestion } from "./SuggestedQuestion";

type Props = {
  current: Draft;
  names: ReturnType<typeof infer> | undefined;
  update: (patch: Partial<Draft>) => void;
  addFiles: (list: FileList) => void;
};

export function DraftEditor({ current, names, update, addFiles }: Props) {
  const extra = useRef<HTMLInputElement>(null);
  const docs = current.documents;
  function record(i: number, patch: Partial<Draft["documents"][number]>) {
    update({
      documents: docs.map((d, j) => (i === j ? { ...d, ...patch } : d)),
    });
  }
  return (
    <>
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
            if (e.target.files) addFiles(e.target.files);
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
  );
}
