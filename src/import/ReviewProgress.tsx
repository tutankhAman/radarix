import { CircleCheck, LoaderCircle } from "lucide-react";
import { useId, useLayoutEffect, useRef } from "react";
import "./review-progress.css";

type Props = {
  title: string;
  subtitle: string;
  steps: string[];
  current: number;
  counts: [string, string][];
  onCancel?: (() => void) | undefined;
};

// Adapted from Radarix's Scan view. Only reported stages move the list.
export function ReviewProgress({
  title,
  subtitle,
  steps,
  current,
  counts,
  onCancel,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const index = Math.max(0, Math.min(steps.length - 1, current));
  useLayoutEffect(() => {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    node.focus();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      className="review-progress"
      onCancel={(e) => {
        e.preventDefault();
        onCancel?.();
      }}
    >
      <div className="review-progress-inner">
        <img className="review-progress-mist" src="/radarix-mist.webp" alt="" />
        <div className="review-progress-mark">
          <img alt="" src="/radarix-icon.svg" width="32" height="32" />
        </div>
        <h1 id={heading}>{title}</h1>
        <p className="review-progress-subtitle">{subtitle}</p>
        {steps.length > 0 && (
          <div className="review-progress-window">
            <ol
              style={{
                transform: `translateY(calc(${2 - index} * var(--row-size)))`,
              }}
            >
              {steps.map((step, i) => (
                <li key={step} aria-current={i === index ? "step" : undefined}>
                  {i === index ? (
                    <LoaderCircle size={20} aria-hidden />
                  ) : i < index ? (
                    <CircleCheck aria-label="Complete" size={20} />
                  ) : (
                    <span className="review-progress-pending" />
                  )}
                  <span>{step}</span>
                  {i === index && (
                    <span className="review-progress-position">
                      {i + 1} / {steps.length}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </div>
        )}
        <dl>
          {counts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p role="status" className="sr-only">
          {steps[index]}{" "}
          {steps.length > 0 && `· ${index + 1} of ${steps.length}`}
        </p>
        {onCancel && (
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </dialog>
  );
}
