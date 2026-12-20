import { type SubmitEvent, useState } from "react";
import { minPasswordLength } from "../lib/password";
import { authenticate } from "./account";
import { action, back, Flow, field, label, primary } from "./Flow";

export function Credentials({
  create,
  cancel,
}: {
  create: boolean;
  cancel: () => void;
}) {
  const [register, toggle] = useState(create);
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    const username = String(data.get("username")).trim();
    const password = String(data.get("password"));
    wait(true);
    warn("");
    try {
      await authenticate(register ? "register" : "login", {
        username,
        password,
      });
    } catch (e) {
      const status = e instanceof Error ? e.message : "";
      warn(
        status === "429"
          ? "Too many attempts. Try again in a minute."
          : status === "cookies"
            ? "Allow cookies and sign in again."
            : register
              ? "Couldn’t create your account. Try another username or sign in."
              : "Couldn’t sign in. Check your username and password and try again.",
      );
      wait(false);
    }
  }
  return (
    <Flow
      step={0}
      login={
        register && !busy
          ? () => {
              warn("");
              toggle(false);
            }
          : undefined
      }
    >
      <h1>{register ? "Create your account" : "Welcome back"}</h1>
      <p>
        {register
          ? "Save your preferences and access your radar on any device."
          : "Log in to open your saved radar."}
      </p>
      <form onSubmit={submit} className="mt-9 grid gap-6">
        <div>
          <label className={label} htmlFor="username">
            Username
          </label>
          <input
            className={field}
            id="username"
            name="username"
            required
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            minLength={3}
            maxLength={30}
            pattern="[A-Za-z0-9_]{3,30}"
            aria-describedby="user-hint"
          />
          <p id="user-hint" className="mt-1.5 text-sm text-neutral-600">
            3–30 letters, numbers or underscores
          </p>
        </div>
        <div>
          <label className={label} htmlFor="password">
            Password
          </label>
          <input
            className={field}
            type="password"
            id="password"
            name="password"
            autoComplete={register ? "new-password" : "current-password"}
            required
            minLength={minPasswordLength}
            maxLength={128}
            aria-describedby="password-hint"
          />
          <p id="password-hint" className="mt-1.5 text-sm text-neutral-600">
            At least {minPasswordLength} characters.
          </p>
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            disabled={busy}
            type="button"
            className={back}
            onClick={cancel}
          >
            Back
          </button>
          <button disabled={busy} className={primary} type="submit">
            {busy ? "Please wait…" : register ? "Create account" : "Log in"}
          </button>
        </div>
      </form>
      {!register && (
        <div className="mt-6 text-center">
          <button
            disabled={busy}
            className={action}
            type="button"
            onClick={() => {
              warn("");
              toggle(true);
            }}
          >
            Create an account
          </button>
        </div>
      )}
    </Flow>
  );
}
