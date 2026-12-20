import { useState } from "react";
import { Credentials } from "./Credentials";
import { action, back, Flow, field, label, primary } from "./Flow";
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
    <fieldset className="min-w-0">
      <legend className={`${label} mb-3`}>{title}</legend>
      <div className="flex flex-wrap gap-2">
        {values.map((value) => {
          const active = selected.includes(value);
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              className="min-h-9 max-w-full cursor-pointer rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-sm wrap-anywhere text-neutral-600 transition-colors aria-pressed:hover:border-neutral-950 hover:border-neutral-400 hover:bg-neutral-50 aria-pressed:border-neutral-950 aria-pressed:text-neutral-950 pointer-coarse:min-h-11"
              onClick={() =>
                change(
                  active
                    ? selected.filter((v) => v !== value)
                    : [...selected, value],
                )
              }
            >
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
  const [login, showLogin] = useState(false);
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
  if (login)
    return <Credentials create={false} cancel={() => showLogin(false)} />;
  return (
    <Flow
      step={step + 1}
      login={() => {
        showLogin(true);
        window.scrollTo(0, 0);
      }}
      sample={sample}
    >
      <form
        className="grid min-w-0 grid-cols-1 gap-8"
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
          <h1 key={step} ref={focusStep} tabIndex={-1} className="outline-none">
            {
              [
                "A little about you",
                "What interests you?",
                "Your radar is ready",
              ][step]
            }
          </h1>
          <p>
            {
              [
                "Only your graduation year is required. Sign out before leaving a shared device.",
                "Choose as many as you like. Leave a category blank to see all options.",
                "Check your details before we personalize your shortlist.",
              ][step]
            }
          </p>
        </div>
        {step === 0 && (
          <div className="grid grid-cols-1 gap-5">
            <label className={label}>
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
            <label className={label}>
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
            <label className={label}>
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
            <label className={label}>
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
              <div className="mt-2 flex items-end gap-2">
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
                <button
                  type="button"
                  className={`${action} min-h-11 px-2`}
                  onClick={add}
                >
                  Add
                </button>
              </div>
              {error && (
                <p className="mt-2 text-sm text-red-700" role="alert">
                  {error}
                </p>
              )}
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <div className="divide-y divide-dashed divide-neutral-200">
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
                  className="flex items-start justify-between gap-3 py-5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 wrap-anywhere">
                    <h2 className={label}>{steps[i]}</h2>
                    {lines.map((line, index) => (
                      <p
                        className="mt-1.5 text-sm leading-relaxed text-neutral-600"
                        key={
                          ["Types", "Roles", "Work", "Skills", "Region"][index]
                        }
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
            <p className="text-sm leading-relaxed text-neutral-600">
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
            className={back}
            type="button"
            onClick={() => (step ? move(step - 1) : cancel())}
          >
            Back
          </button>
          <button type="submit" className={primary}>
            {step < 2
              ? "Continue"
              : editing
                ? "Save changes"
                : "Launch my radar"}
          </button>
        </div>
      </form>
    </Flow>
  );
}
