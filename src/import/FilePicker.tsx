import { ArrowUpRight, CloudUpload } from "lucide-react";
import { useRef, useState } from "react";
import {
  batch,
  policy,
  type Sample,
  sampleJSON,
  samples,
  sampleText,
} from "./samples";

const download = (raw: string) =>
  `data:text/plain;charset=utf-8,${encodeURIComponent(raw)}`;

type Props = {
  files: (list: FileList | Sample | "batch") => void;
  onResume: (() => void) | undefined;
};

export function FilePicker({ files, onResume }: Props) {
  const chooser = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  return (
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
        <small>PDF, Word, images, JSON, TXT, MD · 100 MB per file</small>
      </button>
      <div className="ri-guide">
        {onResume && (
          <button type="button" className="ri-resume" onClick={onResume}>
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
            <strong>JSON</strong> · Upload a case, a batch of cases or a list of
            records with id and text.
          </p>
          <p>
            <strong>PDF, DOCX, JPG, PNG, WebP, TXT or MD</strong> · Build one
            case from several files. Each filename becomes a record ID. For
            multiple records in one file, start each with a label like [D1] or
            D2: on a new line. Scans are read automatically.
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
  );
}
