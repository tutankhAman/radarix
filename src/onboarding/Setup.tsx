import { useState } from "react";
import { action, field, label, primary } from "../archive/styles";
import {
  fields,
  kinds,
  modes,
  type Profile,
  roles,
  skills,
  years,
} from "./profile";

function Choices<T extends string>({
  title,
  values,
  selected,
  change,
}: {
  title: string;
  values: readonly T[];
  selected: T[];
  change: (next: T[]) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">{title}</legend>
      <div className="flex flex-wrap gap-2">
        {values.map((value) => {
          const active = selected.includes(value);
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              className="min-h-11 max-w-full cursor-pointer rounded-full wrap-anywhere border border-[#a3b9b1] bg-white px-4 text-sm font-medium hover:bg-[#eef6f2] aria-pressed:border-[#006556] aria-pressed:bg-[#006556] aria-pressed:text-white"
              onClick={() =>
                change(
                  active
                    ? selected.filter((v) => v !== value)
                    : [...selected, value],
                )
              }
            >
              {active && <span aria-hidden="true">✓ </span>}
              {value}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
function focusStep(title: HTMLHeadingElement | null) {
  if (!title) return;
  title.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

const steps = ["About you", "Preferences", "Review"];
export function Setup({
  initial,
  sample,
  editing,
  cancel,
  finish,
}: {
  initial: Profile;
  sample: boolean;
  editing: boolean;
  cancel: () => void;
  finish: (profile: Profile) => void;
}) {
  const [step, setStep] = useState(0);
  const [draft, set] = useState(initial);
  const [extra, setExtra] = useState("");
  const [error, show] = useState("");
  function move(next: number) {
    setStep(next);
    show("");
  }
  function add() {
    const name = extra.trim();
    const existing =
      [...skills, ...draft.skills].find(
        (x) => x.toLowerCase() === name.toLowerCase(),
      ) ?? name;
    if (!name || draft.skills.includes(existing)) {
      setExtra("");
      return true;
    }
    if (draft.skills.length >= 24) {
      show("Choose up to 24 skills.");
      return false;
    }
    set({ ...draft, skills: [...draft.skills, existing] });
    setExtra("");
    show("");
    return true;
  }
  return (
    <main className="mx-auto w-full max-w-[740px] px-5 pt-7 pb-14 sm:pt-12">
      <div className="mb-8 flex items-center justify-between">
        <ol className="flex items-center gap-2 text-sm font-semibold text-[#51655d] sm:gap-5">
          {steps.map((text, i) => (
            <li
              key={text}
              aria-current={i === step ? "step" : undefined}
              className="flex items-center gap-2 aria-current:text-[#006556]"
            >
              <span
                className={`grid size-8 place-items-center rounded-full ${i <= step ? "bg-[#006556] text-white" : "bg-[#e4ebe6]"}`}
              >
                {i < step ? "✓" : i + 1}
              </span>
              <span className={step === i ? "" : "sr-only sm:not-sr-only"}>
                {text}
              </span>
            </li>
          ))}
        </ol>
        <button type="button" className={action} onClick={cancel}>
          Cancel
        </button>
      </div>
      <form
        className="grid min-w-0 gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (step === 1 && !add()) return;
          if (step < 2) move(step + 1);
          else
            finish({
              ...draft,
              name: draft.name.trim(),
              city: draft.city.trim(),
            });
        }}
      >
        <div>
          <h1
            key={step}
            ref={focusStep}
            tabIndex={-1}
            className="text-[clamp(30px,5vw,44px)] leading-tight font-semibold tracking-[-.045em] outline-none"
          >
            {
              [
                "A little about you",
                "What interests you?",
                "Your radar is ready",
              ][step]
            }
          </h1>
          <p className="mt-2 text-[#50625c]">
            {
              [
                "Only your graduation year is required. Sign out before leaving a shared device.",
                "Pick as many as you like. Leave a category blank to stay open to all options.",
                "Check your details before we curate your synthetic shortlist.",
              ][step]
            }
          </p>
        </div>
        {step === 0 && (
          <div className="grid gap-5 rounded-2xl border border-[#d7ded8] bg-white p-5 font-medium sm:grid-cols-2 sm:p-7">
            <label>
              First name
              <input
                className={field}
                maxLength={40}
                placeholder="Optional"
                autoComplete="off"
                value={draft.name}
                onChange={(e) => set({ ...draft, name: e.target.value })}
              />
            </label>
            <label>
              Graduation year
              <select
                className={field}
                value={draft.year}
                onChange={(e) =>
                  set({ ...draft, year: e.target.value as Profile["year"] })
                }
              >
                {years.map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
            </label>
            <label>
              Field of study
              <select
                className={field}
                value={draft.field}
                onChange={(e) =>
                  set({ ...draft, field: e.target.value as Profile["field"] })
                }
              >
                <option value="">Any field</option>
                {fields.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            <label>
              City
              <input
                className={field}
                placeholder="e.g. Bengaluru"
                maxLength={60}
                value={draft.city}
                onChange={(e) => set({ ...draft, city: e.target.value })}
              />
            </label>
          </div>
        )}
        {step === 1 && (
          <>
            <Choices
              title="Opportunity types"
              values={kinds}
              selected={draft.kinds}
              change={(kinds) => set({ ...draft, kinds })}
            />
            <Choices
              title="Preferred roles"
              values={roles}
              selected={draft.roles}
              change={(roles) => set({ ...draft, roles })}
            />
            <Choices
              title="Work preference"
              values={modes}
              selected={draft.modes}
              change={(modes) => set({ ...draft, modes })}
            />
            <label className={label}>
              Live discovery region
              <select
                className={field}
                value={draft.scope ?? "india"}
                onChange={(e) =>
                  set({
                    ...draft,
                    scope:
                      e.target.value === "worldwide" ? "worldwide" : "india",
                  })
                }
              >
                <option value="india">India</option>
                <option value="worldwide">Worldwide remote</option>
              </select>
            </label>
            <div>
              <Choices
                title="Skills"
                values={[...new Set([...skills, ...draft.skills])]}
                selected={draft.skills}
                change={(skills) => {
                  if (skills.length > 24)
                    return show("Choose up to 24 skills.");
                  show("");
                  set({ ...draft, skills });
                }}
              />
              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  aria-label="Add a skill"
                  className={field}
                  placeholder="Add another skill"
                  maxLength={36}
                  value={extra}
                  onChange={(e) => setExtra(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      add();
                    }
                  }}
                />
                <button type="button" className={action} onClick={add}>
                  Add
                </button>
              </div>
              {error && <p role="alert">{error}</p>}
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <div className="divide-y divide-[#d7ded8] rounded-2xl border border-[#d7ded8] bg-white px-5 sm:px-7">
              {[
                [
                  [
                    draft.name.trim(),
                    `Class of ${draft.year}`,
                    draft.field,
                    draft.city.trim(),
                  ]
                    .filter(Boolean)
                    .join(" · "),
                ],
                [
                  draft.kinds.join(", ") || "All opportunity types",
                  draft.roles.join(", ") || "All roles",
                  draft.modes.join(", ") || "Any work mode",
                  draft.skills.join(", ") || "All skills",
                  draft.scope === "worldwide"
                    ? "Live discovery · Worldwide remote"
                    : "Live discovery · India",
                ],
              ].map((lines, i) => (
                <div
                  key={steps[i]}
                  className="flex items-start justify-between gap-2 py-5"
                >
                  <div className="min-w-0 wrap-anywhere">
                    <h2 className={label}>{steps[i]}</h2>
                    {lines.map((line, index) => (
                      <p
                        className="mt-2"
                        key={["Types", "Roles", "Work", "Skills"][index]}
                      >
                        {line}
                      </p>
                    ))}
                  </div>
                  <button
                    type="button"
                    className={action}
                    aria-label={`Edit ${steps[i]}`}
                    onClick={() => move(i)}
                  >
                    Edit
                  </button>
                </div>
              ))}
            </div>
            <p className="text-sm text-[#50625c]">
              {sample
                ? "This sample stays in this tab."
                : "Radarix saves your profile on the server for 30 days after each save. Sign in on another device to use it there. Reset profile deletes these preferences."}{" "}
              {editing
                ? "Changes reorder your saved opportunities without a new workflow run."
                : "Xpectrum checks a fictional campus feed as of 18 Dec 2026. Your browser personalizes the results and includes 72 practice opportunities."}
            </p>
          </>
        )}
        <div className="flex items-center justify-between gap-3">
          <button
            className={action}
            type="button"
            onClick={() => (step ? move(step - 1) : cancel)}
          >
            Back
          </button>
          <button type="submit" className={primary}>
            {step < 2
              ? "Continue"
              : editing
                ? "Save changes"
                : "Launch my radar"}{" "}
            <span aria-hidden="true"> →</span>
          </button>
        </div>
      </form>
    </main>
  );
}
