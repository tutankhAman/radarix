import type { ReactNode } from "react";
import "./flow.css";

export const field = "flow-field";
export const label = "block text-sm font-medium";
export const action =
  "cursor-pointer text-sm font-medium underline-offset-4 hover:underline";
const button =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border px-5 text-sm font-medium transition-colors disabled:cursor-wait disabled:opacity-60";
export const primary = `${button} border-black bg-neutral-900 text-white shadow-xs hover:bg-black`;
export const secondary = `${button} border-neutral-300 bg-white shadow-xs hover:bg-neutral-50`;
export const back = `${secondary} flow-back gap-2`;

export function JudgeLink() {
  return (
    <a className={action} href="/judge">
      Skip setup for judges <span aria-hidden="true">↗</span>
    </a>
  );
}

const steps = [
  ["Account", "Log in or create an account"],
  ["About you", "Your studies and location"],
  ["Preferences", "Roles, work preferences and skills"],
  ["Review", "Check your details"],
];

export function Flow({
  step,
  sample,
  login,
  children,
}: {
  step: number;
  sample?: boolean;
  login: (() => void) | undefined;
  children: ReactNode;
}) {
  const visible = sample ? steps.slice(1) : steps;
  const current = sample ? step - 1 : step;
  return (
    <main className="radar-flow">
      <aside className="flow-sidebar radar-mist">
        <img src="/radarix-logo.svg" width="112" height="29" alt="Radarix" />
        <ol aria-label="Setup progress">
          {visible.map(([name, description], i) => (
            <li key={name} aria-current={current === i ? "step" : undefined}>
              <span className="flow-number">
                {i < current ? (
                  <>
                    <span className="sr-only">Completed</span>
                    <svg
                      aria-hidden="true"
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      fill="none"
                    >
                      <path
                        d="m3 8 3 3 7-7"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </>
                ) : (
                  i + 1
                )}
              </span>
              <div>
                <span className="font-semibold">{name}</span>
                <p>{description}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="flow-links">
          {login && (
            <button type="button" className={action} onClick={login}>
              Log in
            </button>
          )}
          <JudgeLink />
        </div>
      </aside>
      <div className="flow-panel">
        <div className="mx-auto max-w-[480px]">
          <img
            className="mb-7"
            src="/radarix-icon.svg"
            alt=""
            width="36"
            height="36"
          />
          {children}
        </div>
      </div>
    </main>
  );
}
