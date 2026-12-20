import { Sparkles } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Draft } from "./draft";

export function SuggestedQuestion({
  draft,
  change,
}: {
  draft: Draft;
  change: (question: string) => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const hint = draft.suggested ? draft.question : "";
  const accept = () => {
    if (hint) change(hint);
  };
  useEffect(() => {
    const element = field.current;
    if (
      element &&
      draft.suggested &&
      !matchMedia("(pointer: coarse)").matches
    ) {
      element.focus({ preventScroll: true });
    }
  }, [draft.suggested]);
  return (
    <div className="ri-question">
      <label htmlFor="ri-question">Question</label>
      <textarea
        ref={field}
        id="ri-question"
        data-field="question"
        data-origin={hint ? (draft.model ? "meta" : "local") : "entered"}
        value={draft.suggested ? "" : draft.question}
        rows={2}
        placeholder={hint || "Enter a student and drive question"}
        aria-description={
          hint
            ? `${draft.model ? "AI suggestion" : "Suggested question"}: ${hint} Press Tab to accept, or type to replace it.`
            : undefined
        }
        onKeyDown={(e) => {
          if (
            e.key === "Tab" &&
            !e.shiftKey &&
            !e.altKey &&
            !e.metaKey &&
            !e.ctrlKey &&
            hint
          )
            accept();
        }}
        onChange={(e) => change(e.target.value)}
      />
      {hint && (
        <button
          type="button"
          tabIndex={-1}
          className="ri-accept"
          onClick={() => {
            accept();
            field.current?.focus();
          }}
          aria-label="Accept suggested question"
        >
          <span className="ri-origin">
            {draft.model && <Sparkles size={14} aria-hidden="true" />}
            {draft.model ? "AI suggestion" : "Suggested question"}
          </span>
          <span className="ri-shortcut">
            <kbd className="ri-key">Tab</kbd> Accept
          </span>
        </button>
      )}
    </div>
  );
}
