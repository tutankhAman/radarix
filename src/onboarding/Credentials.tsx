import { type SubmitEvent, useState } from "react";
import { action, field, primary, warning } from "../archive/styles";
import { authenticate } from "./account";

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
    <main className="mx-auto max-w-[500px] px-5 py-8 sm:py-16">
      <p className="text-sm font-semibold text-[#006556]">Student account</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">
        {register ? "Create your account" : "Welcome back"}
      </h1>
      <p className="mt-3 text-[#486158]">
        {register
          ? "Save your preferences and use them on any device. Keep your password safe. There’s no email recovery."
          : "Sign in to open your saved radar."}
      </p>
      <form onSubmit={submit} className="mt-7 space-y-5">
        <label className="block font-medium">
          Username
          <input
            className={field}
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
          <span id="user-hint" className="text-sm font-normal text-[#486158]">
            3–30 letters, numbers or underscores
          </span>
        </label>
        <label className="block font-medium">
          Password
          <input
            className={field}
            type="password"
            name="password"
            autoComplete={register ? "new-password" : "current-password"}
            required
            minLength={12}
            maxLength={128}
            aria-describedby="password-hint"
          />
          <span
            id="password-hint"
            className="text-sm font-normal text-[#486158]"
          >
            At least 12 characters
          </span>
        </label>
        {error && (
          <div role="alert" className={warning}>
            {error}
          </div>
        )}
        <button disabled={busy} className={`${primary} w-full`} type="submit">
          {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
        </button>
      </form>
      <div className="mt-4 flex flex-wrap justify-between">
        <button
          disabled={busy}
          className={action}
          type="button"
          onClick={() => {
            warn("");
            toggle(!register);
          }}
        >
          {register ? "Already registered? Sign in" : "Create an account"}
        </button>
        <button
          disabled={busy}
          type="button"
          className={action}
          onClick={cancel}
        >
          Back
        </button>
      </div>
      <a
        className="mt-5 inline-block py-3 font-semibold text-[#006556] underline"
        href="/judge"
      >
        Judge evaluation without sign-in
      </a>
    </main>
  );
}
