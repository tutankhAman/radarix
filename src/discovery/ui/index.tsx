import {
  ArrowUpRight,
  FileSearch,
  Globe2,
  GraduationCap,
  History,
  Radar,
  Radio,
  Sparkles,
} from "lucide-react";
import {
  type SubmitEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { label, action as secondary } from "../../archive/styles";
import { DiscoveryMode, modeHeader } from "../../DiscoveryMode";
import { type Account, WithProfile } from "../../onboarding/account";
import {
  cohorts,
  type Discovery,
  type Profile,
  type Scope,
} from "../contracts";
import { emptyProfile } from "../fit/match";
import {
  type Action,
  expires,
  readHistory,
  request,
  retain,
  SearchError,
} from "./client";
import { Fit, type FitHandle } from "./Fit";
import { Attribution, local, Results, summary } from "./Results";

const select = `block mt-1 w-full min-h-11 rounded-xl bg-[#f5f7f7] pl-3 text-[15px] font-medium cursor-pointer appearance-none bg-[url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2016%2016'%3E%3Cpath%20d='M3%206L8%2011L13%206'%20fill='none'%20stroke='%23006556'%20stroke-width='2'/%3E%3C/svg%3E")] bg-size-[16px] bg-position-[right_12px_center] bg-no-repeat pr-10 forced-colors:appearance-auto`;

function Masthead({ reset }: { reset: (() => void) | null }) {
  return (
    <header className={modeHeader}>
      <a href="/" className="flex min-h-11 w-fit items-center">
        <img
          alt=""
          src="/radarix-logo.svg"
          width={112}
          height={29}
          className="w-22 sm:w-28"
        />
        <span className="sr-only">Radarix</span>
      </a>
      <DiscoveryMode current="/discover" />
      <div className="flex flex-wrap items-center justify-end gap-x-2 text-sm font-semibold text-[#006556] sm:gap-x-5">
        <a
          href="/archive"
          className="inline-flex min-h-11 items-center hover:underline"
        >
          Evaluation{" "}
          <span aria-hidden="true" className="ml-1">
            ↗
          </span>
        </a>
        {reset && (
          <button type="button" className={secondary} onClick={reset}>
            Reset
          </button>
        )}
      </div>
    </header>
  );
}

type View = { result: Discovery; saved: boolean; comparison: string | null };
function difference(original: Discovery, updated: Discovery) {
  const previous = new Map(original.leads.map((l) => [l.id, l.action]));
  if (
    previous.size !== updated.leads.length ||
    updated.leads.some((l) => !previous.has(l.id)) ||
    original.policyVersion !== updated.policyVersion ||
    original.scope !== updated.scope
  )
    return "The source data or policy changed. These results cannot be compared directly.";
  const changes = updated.leads.filter(
    (l) => previous.get(l.id) !== l.action,
  ).length;
  return changes === 0
    ? "Same listings, same decisions for both classes."
    : `${changes} of ${previous.size} listing decisions changed from the class of ${original.profileId.slice(-4)}.`;
}
const expired = "Search expired. Select Discover to check current listings.";
export function DiscoveryPage() {
  return (
    <WithProfile>{(account) => <SearchPage account={account} />}</WithProfile>
  );
}
function SearchPage({ account }: { account: Account }) {
  const prefs = account.data?.profile;
  const [defaults] = useState(() => ({
    ...emptyProfile,
    field: prefs?.field === "Other" ? "" : (prefs?.field ?? ""),
    skills: prefs?.skills.join(", ") ?? "",
  }));
  const [history, setHistory] = useState(readHistory);
  const [view, setView] = useState<View | null>(null);
  const [student, update] = useState<typeof emptyProfile>(defaults);
  const [profile, setProfile] = useState<Profile>(
    prefs ? `class-${prefs.year}` : "class-2027",
  );
  const [scope, setScope] = useState<Scope>(prefs?.scope ?? "india");
  const [pending, setPending] = useState<Action | null>(null);
  const [retry, setRetry] = useState<Action | null>(null);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const [last] = history;
  const result = view?.result;
  const [editing, edit] = useState(false);
  const compact = !!result?.leads.length && !editing;
  const fit = useRef<FitHandle>(null);
  const reset = useCallback(() => {
    active.current?.abort();
    active.current = null;
    update(defaults);
    setPending(null);
    setRetry(null);
    setView(null);
    setError("");
  }, [defaults]);
  useEffect(() => {
    function clear() {
      update(defaults);
      active.current?.abort();
      active.current = null;
    }
    function onShow(event: PageTransitionEvent) {
      if (event.persisted) reset();
    }
    window.addEventListener("pagehide", clear);
    window.addEventListener("pageshow", onShow);
    return () => {
      clear();
      window.removeEventListener("pagehide", clear);
      window.removeEventListener("pageshow", onShow);
    };
  }, [reset, defaults]);
  useEffect(() => {
    if (!result) return;
    const end = expires(result);
    let timer: number;
    function check() {
      clearTimeout(timer);
      const remaining = end - Date.now();
      if (remaining <= 0) {
        setView(null);
        if (!retry && !active.current) setError(expired);
      } else timer = window.setTimeout(check, Math.min(remaining, 2147483647));
    }
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [result, retry]);

  function saveHistory(ids: ReturnType<typeof readHistory>) {
    setHistory(ids);
    try {
      retain(ids);
    } catch {
      setError("Search history couldn’t be updated in this tab.");
    }
  }
  async function run(action: Action) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setError("");
    setRetry(null);
    setPending(action);
    try {
      const data = await request(
        action,
        AbortSignal.any([controller.signal, AbortSignal.timeout(45000)]),
      );
      if (controller.signal.aborted) return;
      const comparison =
        action.kind === "discover" &&
        result &&
        action.query.snapshotId === result.requestId
          ? difference(result, data)
          : null;
      setView({ result: data, saved: action.kind === "open", comparison });
      edit(false);
      setProfile(data.profileId);
      setScope(data.scope);
      saveHistory(
        [
          {
            id: data.requestId,
            checked: new Date(data.observedAt).toISOString(),
            until: new Date(expires(data)).toISOString(),
          },
          ...history.filter(({ id }) => id !== data.requestId),
        ].slice(0, 20),
      );
    } catch (e) {
      if (controller.signal.aborted) return;
      if (e instanceof SearchError) {
        if (e.status === 401) {
          reset();
        }
        if (e.status === 410 || e.status === 404) {
          const revoked =
            action.kind === "open" ? action.requestId : action.query.snapshotId;
          if (revoked) {
            saveHistory(history.filter(({ id }) => id !== revoked));
            if (revoked === result?.requestId) setView(null);
          }
        }
        if (e.status === 409)
          setRetry({
            kind: "open",
            requestId:
              action.kind === "open"
                ? action.requestId
                : action.query.requestId,
          });
        setError(e.message);
      } else {
        setRetry(action);
        setError(
          "The connection was interrupted. Retry the same request to check its outcome.",
        );
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        setPending(null);
      }
    }
  }
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    run({
      kind: "discover",
      query: { profileId: profile, scope, requestId: crypto.randomUUID() },
    });
  }
  function open(id: string) {
    run({ kind: "open", requestId: id });
  }
  function compare() {
    if (!result) return;
    run({
      kind: "discover",
      query: {
        profileId:
          result.profileId === "class-2027" ? "class-2028" : "class-2027",
        scope: result.scope,
        requestId: crypto.randomUUID(),
        snapshotId: result.requestId,
      },
    });
  }
  return (
    <div className="bg-[#f8faf6] font-['DM_Sans_Variable',sans-serif]">
      <main className="mx-auto min-h-dvh max-w-[1240px] px-4 pb-14 text-[#142329] tabular-nums wrap-anywhere sm:px-10 [&_:focus-visible]:outline-3 [&_:focus-visible]:outline-offset-3 [&_:focus-visible]:outline-[#1958c7]">
        <Masthead reset={result ? reset : null} />
        <section
          className={`relative isolate overflow-hidden rounded-[28px] bg-[#e1f1fc] ${result ? "p-4 sm:p-5" : "p-5 sm:p-9 lg:p-11"}`}
        >
          <img
            src="/radarix-mist.webp"
            alt=""
            className="absolute inset-0 -z-10 size-full object-cover object-[44%_50%]"
          />
          <div className="absolute inset-0 -z-10 bg-linear-to-r from-white/90 via-white/40 to-white/10" />
          <div
            className={
              result
                ? "mb-3 flex flex-wrap items-center justify-between gap-x-3"
                : "mb-5"
            }
          >
            {!result && (
              <div className="mb-5 flex items-center gap-2 text-sm font-semibold">
                <Radio size={18} aria-hidden />
                Live discovery · Remote work
              </div>
            )}
            <h1
              className={
                result
                  ? "text-2xl font-semibold tracking-tight"
                  : "max-w-[16ch] text-[clamp(36px,5vw,64px)] leading-[1.02] font-medium tracking-[-.06em]"
              }
            >
              Find early-career roles
            </h1>
            {!result && (
              <p className="mt-4 max-w-[43ch] text-[15px] leading-relaxed sm:text-lg">
                Explore remote internships and junior jobs. Check eligibility,
                deadlines and skills against the original listings.
              </p>
            )}
            {prefs && (
              <p className="mt-2 text-sm font-medium">
                {account.data?.sample
                  ? "Sample profile"
                  : account.revision
                    ? "Saved profile"
                    : "Browser profile"}{" "}
                · Class of {prefs.year}
                {prefs.field && ` · ${prefs.field}`}
                {prefs.skills.length > 0 &&
                  ` · ${prefs.skills.length} ${prefs.skills.length === 1 ? "skill" : "skills"}`}
              </p>
            )}
          </div>
          <fieldset className="min-w-0" disabled={!!pending}>
            {last && (
              <div className="mb-3 flex flex-wrap items-start justify-between gap-x-3 rounded-2xl bg-white px-4 py-1 shadow-sm">
                {!result && (
                  <button
                    className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold hover:underline"
                    type="button"
                    onClick={() => open(last.id)}
                  >
                    <History aria-hidden size={16} />
                    Open last search
                    {last.checked && (
                      <span
                        aria-hidden="true"
                        className="text-xs font-medium text-slate-600"
                      >
                        {local(last.checked)}
                      </span>
                    )}
                  </button>
                )}
                <details className="max-w-full text-sm">
                  <summary className="min-h-11 cursor-pointer py-3 font-semibold text-[#006556] hover:underline">
                    Search history · {history.length}
                  </summary>
                  <p className="max-w-prose text-[#50625c]">
                    Searches in this tab, most recently opened first. Opening a
                    saved search never contacts providers.
                  </p>
                  {history.map(({ id, checked, until }) => (
                    <button
                      className="block min-h-11 cursor-pointer text-left text-sm text-[#006556] hover:underline"
                      type="button"
                      key={id}
                      onClick={() => open(id)}
                    >
                      {checked ? local(checked) : "Saved search"} ·{" "}
                      {id.slice(0, 6)}
                      {until && (
                        <span className="block text-xs text-slate-600">
                          Expires {local(until)}
                        </span>
                      )}
                      {id === result?.requestId ? " · Current" : ""}
                    </button>
                  ))}
                </details>
              </div>
            )}
            <form
              onSubmit={submit}
              className={
                compact
                  ? "flex flex-wrap items-center justify-between gap-2 text-sm font-semibold"
                  : "grid grid-cols-1 items-end gap-3 rounded-[22px] bg-white/95 p-4 text-sm font-semibold shadow-[0_3px_16px_#17272a0a] sm:grid-cols-2 lg:flex lg:gap-5 lg:p-5 [&_label]:min-w-0 [&_label]:flex-1"
              }
            >
              {compact ? (
                <button
                  className="min-h-11 cursor-pointer rounded-full bg-white px-4 text-sm font-semibold hover:bg-slate-50"
                  type="button"
                  onClick={() => {
                    edit(true);
                    requestAnimationFrame(() =>
                      document.getElementById("discovery-year")?.focus(),
                    );
                  }}
                >
                  Edit search
                </button>
              ) : (
                <>
                  <label>
                    <span className="inline-flex items-center gap-2">
                      <GraduationCap size={16} aria-hidden />
                      Graduation year
                    </span>
                    <select
                      className={select}
                      id="discovery-year"
                      value={profile}
                      onChange={(e) => setProfile(e.target.value as Profile)}
                    >
                      {cohorts.map((id) => (
                        <option key={id} value={id}>
                          Class of {id.slice(-4)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className="inline-flex items-center gap-2">
                      <Globe2 size={16} aria-hidden />
                      Work location
                    </span>
                    <select
                      className={select}
                      value={scope}
                      onChange={(e) =>
                        setScope(
                          e.target.value === "worldwide"
                            ? "worldwide"
                            : "india",
                        )
                      }
                    >
                      <option value="india">India</option>
                      <option value="worldwide">Worldwide remote</option>
                    </select>
                  </label>
                </>
              )}
              <button
                className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#10191d] px-4 sm:px-7 text-white transition-colors hover:bg-[#104f47] disabled:cursor-progress sm:col-span-full lg:mb-0"
                type="submit"
              >
                <Radar size={18} aria-hidden />
                Discover
                <ArrowUpRight size={16} aria-hidden />
              </button>
            </form>
          </fieldset>
        </section>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 text-sm text-[#445450]">
          <Attribution />
          {prefs && (
            <p>
              Preferences rank roles within each group. Searches won’t edit your
              profile.
            </p>
          )}
        </div>
        {!result && !pending && !error && (
          <section
            aria-label="How live discovery works"
            className="mt-4 grid gap-4 sm:grid-cols-3"
          >
            {[
              {
                Icon: Radar,
                title: "Search both boards",
                text: "Choose India or worldwide remote. Discover starts a new search. Reopen a saved one from this tab for free.",
                color: "bg-[#e0f5ee]",
              },
              {
                Icon: FileSearch,
                title: "Review the evidence",
                text: "See which roles match your graduation year and what to ask employers before applying.",
                color: "bg-[#e6ecff]",
              },
              {
                Icon: Sparkles,
                title: "Check your fit",
                text: "Choose a supported Jobicy role for an optional AI check. Each new check uses credits.",
                color: "bg-[#f3e9ff]",
              },
            ].map(({ Icon, title, text, color }) => (
              <div
                key={title}
                className="rounded-[24px] border border-[#e5e9ec] bg-white p-6"
              >
                <span
                  className={`mb-4 grid size-10 place-items-center rounded-2xl ${color}`}
                >
                  <Icon aria-hidden size={20} />
                </span>
                <h2 className="text-lg font-semibold tracking-tight">
                  {title}
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-[#52615f]">
                  {text}
                </p>
              </div>
            ))}
          </section>
        )}

        <div
          role="status"
          className={
            pending ? "mx-auto mt-4 max-w-[960px] text-[#006556]" : "sr-only"
          }
        >
          {pending
            ? pending.kind === "open"
              ? "Opening saved search…"
              : pending.query.snapshotId
                ? "Comparing the same listings…"
                : "Checking both providers…"
            : result
              ? summary(result)
              : ""}
        </div>
        {error && (
          <div
            role="alert"
            className="mx-auto my-4 max-w-[960px] rounded-lg bg-[#fceae8] px-5 py-4 text-[#a1282c]"
          >
            {error}
            {retry && (
              <button
                className={secondary}
                type="button"
                onClick={() => run(retry)}
              >
                {retry.kind === "open" ? "Check status" : "Retry request"}
              </button>
            )}
          </div>
        )}
        {(error || pending) && result && (
          <div className={label}>Previous result</div>
        )}
        {result && Date.now() < expires(result) && (
          <Results
            revealFit={(id) => fit.current?.reveal(id)}
            preferences={prefs}
            key={result.requestId}
            fitPanel={
              <Fit
                ref={fit}
                result={result}
                student={student}
                update={update}
                busy={!!pending}
              />
            }
            result={result}
            busy={!!pending}
            saved={view.saved}
            comparison={view.comparison}
            compare={compare}
          />
        )}
      </main>
    </div>
  );
}
