import { useRef, useState } from "react";
import { call } from "../archive/api";
import { Live } from "../archive/Live";
import { action, primary, warning } from "../archive/styles";
import { Brand } from "../Brand";
import { DiscoveryMode, modeHeader } from "../DiscoveryMode";
import type { Progress } from "../lib/live";
import {
  type Account,
  authenticate,
  cache,
  forgetProfile,
  WithProfile,
  writeProfile,
} from "./account";
import { Credentials } from "./Credentials";
import { campusIds } from "./catalog";
import { Landscape } from "./Illustration";
import {
  blank,
  claimRequest,
  clearRequest,
  localProfile,
  type Profile,
  removeLocalProfile,
  type Saved,
  sample,
  save,
} from "./profile";
import { Setup } from "./Setup";
import { Shortlist } from "./Shortlist";
export function Onboarding() {
  return <WithProfile>{(account) => <Radar initial={account} />}</WithProfile>;
}
function Radar({ initial }: { initial: Account }) {
  const [mode, setMode] = useState<"login" | "register" | null>(null);
  const [sampleStored, setSampleStored] = useState(true);
  async function logout() {
    setSaving(true);
    try {
      await authenticate("logout");
    } catch {
      warn("Couldn’t sign out. Please try again.");
      setSaving(false);
    }
  }
  const [legacy, setLegacy] = useState(() =>
    initial.id && !initial.data ? localProfile() : null,
  );
  const [importing, setImporting] = useState(false);
  const revision = useRef(initial.revision);
  const [saving, setSaving] = useState(false);
  async function submit(profile: Profile) {
    if (saving || active.current) return;
    const previous = revision.current;
    if (!data?.sample) {
      setSaving(true);
      try {
        revision.current = await writeProfile(
          initial.id,
          profile,
          revision.current,
        );
      } catch {
        warn(
          "Couldn’t save your profile. Check cookies and your connection. Reload if another tab changed it.",
        );
        window.scrollTo(0, 0);
        return;
      } finally {
        setSaving(false);
      }
    }
    if (data) {
      const stored = store({ ...data, profile });
      if (
        stored &&
        previous &&
        revision.current !== previous &&
        !cache(null, previous)
      )
        warn("Clear site data to remove an older campus cache.");
    } else if (importing && legacy) {
      if (store({ ...legacy, profile })) {
        if (!removeLocalProfile(legacy))
          warn(
            "Your profile was saved. Clear site data to remove the old local copy.",
          );
        setLegacy(null);
      }
      setImporting(false);
    } else await launch(profile);
  }
  async function reset() {
    if (saving) return;
    if (!data?.sample && revision.current) {
      setSaving(true);
      try {
        await forgetProfile(initial.id, revision.current);
      } catch {
        warn("Couldn’t remove your saved profile. Reload and retry.");
        window.scrollTo(0, 0);
        return;
      } finally {
        setSaving(false);
      }
    }
    pending.current[data?.sample ? "sample" : "personal"] = "";
    clearRequest(!!data?.sample);
    store(null);
    revision.current = null;
  }
  const [data, setData] = useState(initial.data);
  const [editing, edit] = useState(
    !!initial.id && !initial.data && location.search === "?setup=1",
  );
  const [busy, wait] = useState(false);
  const [progress, report] = useState<Progress | null>(null);
  const [notice, warn] = useState("");
  const pending = useRef({ personal: "", sample: "" });
  const active = useRef(false);
  function store(next: Saved | null) {
    if (!next && data?.sample) {
      if (save(null) || !sampleStored) location.replace("/");
      else warn("Couldn’t close this sample. Close the tab to leave.");
      return;
    }
    const stored = cache(next, revision.current);
    if (next?.sample) setSampleStored(stored);
    setData(next);
    warn(
      stored
        ? ""
        : next
          ? "Storage is unavailable. This shortlist may not reopen after a reload."
          : "This browser blocked removal. Clear site data before leaving this device.",
    );
    edit(false);
    window.scrollTo(0, 0);
    return stored;
  }
  async function launch(profile: Profile, isSample = false) {
    if (active.current) return;
    active.current = true;
    const slot = isSample ? "sample" : "personal";
    pending.current[slot] ||= claimRequest(isSample);
    report(null);
    wait(true);
    window.scrollTo(0, 0);
    let next: Saved = {
      profile,
      sample: isSample,
      ids: data?.sample === isSample ? data.ids : [],
      status: "unavailable",
    };
    cache(next, revision.current);
    try {
      const { result } = await call(
        {
          kind: "start",
          caseId: "multiple-match",
          requestId: pending.current[slot],
        },
        report,
      );
      if (result.status !== "unavailable")
        next = { ...next, ids: campusIds(result), status: result.status };
      pending.current[slot] = "";
      clearRequest(isSample);
    } catch {
      // An interrupted workflow may already have run. Retry with the same request ID.
    } finally {
      store(next);
      active.current = false;
      wait(false);
    }
  }
  const showModes = data && sampleStored && !editing && !busy && !saving;
  return (
    <div className="min-h-dvh bg-[#f8faf6] text-[#15372e] selection:bg-[#ceecd7]">
      <header
        className={`mx-auto max-w-[1240px] sm:px-10 ${showModes ? modeHeader + " px-4" : "flex min-h-20 flex-wrap items-center justify-between gap-2 px-5"}`}
      >
        <div className="text-[25px]">
          <Brand />
        </div>
        {showModes && <DiscoveryMode current="/" />}
        <nav className="flex flex-wrap items-center justify-end gap-2 text-sm font-semibold text-[#006556] sm:gap-5">
          {!data?.sample &&
            !busy &&
            !saving &&
            !editing &&
            !mode &&
            (initial.id ? (
              <button className="py-3" type="button" onClick={logout}>
                Sign out<span className="sr-only"> {initial.username}</span>
              </button>
            ) : (
              <button
                className="py-3"
                type="button"
                onClick={() => setMode("login")}
              >
                Sign in
              </button>
            ))}
          <a
            href="/judge"
            className="inline-flex min-h-11 items-center gap-2 hover:underline"
          >
            Judge evaluation <span aria-hidden="true">↗</span>
          </a>
        </nav>
      </header>
      {notice && (
        <div role="alert" className={`${warning} mx-auto max-w-[740px]`}>
          {notice}
        </div>
      )}
      {saving && (
        <div role="status" className="text-center">
          Updating profile…
        </div>
      )}
      <div inert={saving}>
        {mode ? (
          <Credentials
            create={mode === "register"}
            cancel={() => setMode(null)}
          />
        ) : busy ? (
          <main className="mx-auto max-w-[720px] px-5 pt-[12vh]">
            <h1 className="text-3xl font-semibold tracking-tight">
              Preparing your shortlist
            </h1>
            <div role="status" className="mt-6 rounded-xl bg-[#e1f2ec] p-5">
              {progress ? (
                <Live progress={progress} />
              ) : (
                "Connecting to Xpectrum…"
              )}
            </div>
          </main>
        ) : editing ? (
          <>
            {!data && legacy && (
              <div className="mx-auto max-w-[740px] px-5 pt-5 text-sm">
                {importing
                  ? "Save changes to transfer this device’s profile to your account."
                  : "An earlier profile is on this device. Import it only if it’s yours."}
                <button
                  className={action}
                  type="button"
                  onClick={() => setImporting(!importing)}
                >
                  {importing ? "Start fresh" : "Review local profile"}
                </button>
              </div>
            )}
            <Setup
              key={importing ? "import" : "normal"}
              initial={
                data?.profile ??
                (importing ? legacy?.profile : undefined) ??
                blank
              }
              editing={!!data || importing}
              cancel={() => {
                setImporting(false);
                edit(false);
                window.scrollTo(0, 0);
              }}
              sample={!!data?.sample}
              finish={submit}
            />
          </>
        ) : data ? (
          <Shortlist
            key={data.sample ? "sample" : "personal"}
            data={data}
            trySample={() => void launch(sample, true)}
            edit={() => {
              edit(true);
              window.scrollTo(0, 0);
            }}
            refresh={() => void launch(data.profile, data.sample)}
            reset={reset}
          />
        ) : (
          <main className="mx-auto grid max-w-[1240px] items-center gap-8 px-5 pt-3 pb-10 sm:px-10 sm:pt-10 lg:min-h-[calc(100dvh-120px)] lg:grid-cols-[1fr_1fr] lg:gap-14 lg:pt-0">
            <div className="lg:pl-4">
              <p className="flex items-center gap-2 text-sm font-semibold tracking-wide text-[#006556]">
                <span className="size-2 rounded-full bg-[#168362]" /> Student
                opportunity radar
              </p>
              <h1 className="mt-5 text-[clamp(44px,6vw,82px)] leading-[1.01] font-semibold tracking-[-.065em]">
                Find your next
                <br />
                <span className="font-serif font-normal tracking-[-.05em] text-[#006556] italic">
                  opportunity.
                </span>
              </h1>
              <p className="mt-6 max-w-[420px] text-[17px] leading-relaxed text-[#486158] sm:text-lg">
                Tell Radarix what you’re looking for. Get a shortlist of
                internships, jobs and programs that fit your graduation year and
                interests.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  className={`${primary} w-full sm:w-auto`}
                  onClick={() =>
                    initial.id ? edit(true) : setMode("register")
                  }
                >
                  Set up my radar <span aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  className={
                    action +
                    " w-full border border-[#96b4ab] px-4 hover:bg-[#eaf4ee] sm:w-auto"
                  }
                  onClick={() => void launch(sample, true)}
                >
                  Use sample profile
                </button>
              </div>
              <p className="mt-5 max-w-[410px] text-sm leading-6 text-[#50625c]">
                Try Mira’s sample profile for the class of 2027. All listings
                are fictional. No sign-in required.
              </p>
            </div>
            <div className="aspect-[1.5] overflow-hidden rounded-[32px] bg-[#b6dacc] sm:aspect-[1.8] lg:aspect-square lg:rounded-[56px]">
              <Landscape />
            </div>
          </main>
        )}
      </div>
    </div>
  );
}
