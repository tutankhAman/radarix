import {
  type SubmitEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  field,
  label,
  primary,
  action as secondary,
} from "../../archive/styles";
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
import { Fit } from "./Fit";
import { Attribution, Results, summary } from "./Results";

const select = `${field} cursor-pointer appearance-none bg-[url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2016%2016'%3E%3Cpath%20d='M3%206L8%2011L13%206'%20fill='none'%20stroke='%23006556'%20stroke-width='2'/%3E%3C/svg%3E")] bg-size-[16px] bg-position-[right_12px_center] bg-no-repeat pr-10 forced-colors:appearance-auto`;

function Masthead({ reset }: { reset: (() => void) | null }) {
  return (
    <header className="flex min-h-17 flex-wrap items-center gap-x-6 gap-y-1 border-b border-[#d7ded8] py-2">
      <div className="mr-auto flex items-center gap-2.5 text-[19px] font-bold tracking-[-0.04em]">
        <svg
          aria-hidden="true"
          width="32"
          height="32"
          viewBox="0 0 32 32"
          fill="none"
          stroke="#006556"
          strokeWidth="2"
        >
          <circle cx="16" cy="16" r="14" />
          <path d="M8 16a8 8 0 1 0 8-8M16 16 26 6" />
          <circle cx="16" cy="16" r="2" fill="#006556" />
        </svg>
        Opportunity Radar
      </div>
      <nav
        className="order-3 flex w-full items-center gap-2 sm:order-none sm:w-auto"
        aria-label="Mode"
      >
        <a
          href="/archive"
          className="inline-flex min-h-11 items-center rounded-lg px-3 text-[15px] font-semibold text-[#006556] hover:bg-[#e1f2ec]"
        >
          Evaluation
        </a>
        <a
          href="/discover"
          aria-current="page"
          className="inline-flex min-h-11 items-center rounded-md bg-[#e1f2ec] px-3 text-[15px] font-semibold text-[#006556] inset-shadow-[0_-2px_#006556]"
        >
          Live discovery
        </a>
      </nav>
      {reset && (
        <button type="button" className={secondary} onClick={reset}>
          Reset
        </button>
      )}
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

  function saveIds(ids: string[]) {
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
      setProfile(data.profileId);
      setScope(data.scope);
      saveIds(
        [
          data.requestId,
          ...history.filter((id) => id !== data.requestId),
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
            saveIds(history.filter((id) => id !== revoked));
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
    <main className="mx-auto min-h-dvh max-w-[1248px] px-4 pb-14 text-[#172724] tabular-nums wrap-anywhere sm:px-8 lg:px-12 [&_:focus-visible]:outline-3 [&_:focus-visible]:outline-offset-3 [&_:focus-visible]:outline-[#1958c7]">
      <Masthead reset={result ? reset : null} />
      <div
        className={
          result
            ? "mt-5 flex flex-wrap items-center justify-between gap-x-6"
            : "mx-auto mt-8 max-w-[960px] sm:mt-20"
        }
      >
        {!result && <div className={label}>Live discovery · Remote work</div>}
        <h1
          className={
            result
              ? "text-2xl font-semibold tracking-tight"
              : "mt-4 max-w-[20ch] font-[Georgia,serif] text-[clamp(40px,6vw,72px)] leading-[1.04] tracking-[-0.05em]"
          }
        >
          Find early-career roles
        </h1>
        {!result && (
          <p className="mt-4 max-w-[58ch] text-[#50625c] sm:text-lg">
            Search remote internships, junior roles and entry-level jobs. See
            which listings confirm your eligibility and which need a closer
            look.
          </p>
        )}
        <Attribution />
        <div className="mt-4 flex max-w-full flex-wrap items-center gap-2 text-sm text-[#305346]">
          <a
            className="font-semibold text-[#006556] underline underline-offset-4"
            href="/"
          >
            ← My radar
          </a>
          {prefs && (
            <span className="wrap-anywhere">
              {account.data?.sample
                ? "Sample profile"
                : account.revision
                  ? "Saved profile"
                  : "Browser profile"}{" "}
              · Class of {prefs.year}
              {prefs.field && ` · ${prefs.field}`}
              {prefs.skills.length > 0 &&
                ` · ${prefs.skills.length} ${prefs.skills.length === 1 ? "skill" : "skills"}`}
            </span>
          )}
        </div>
        {prefs && (
          <p className="mt-1 max-w-[68ch] text-sm text-[#50625c]">
            Your preferences order roles within each screening group. Changing
            the search won’t edit your profile.
          </p>
        )}
      </div>
      <fieldset
        disabled={!!pending}
        className={
          result ? "mt-3 min-w-0" : "mx-auto mt-4 min-w-0 max-w-[960px]"
        }
      >
        <form
          onSubmit={submit}
          className="grid grid-cols-1 items-end gap-4 rounded-xl border border-[#d7ded8] bg-white p-5 text-sm font-semibold sm:grid-cols-2 lg:flex lg:p-6 [&_label]:min-w-0 [&_label]:flex-1"
        >
          <label>
            Graduation year
            <select
              className={select}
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
            Work location
            <select
              className={select}
              value={scope}
              onChange={(e) =>
                setScope(e.target.value === "worldwide" ? "worldwide" : "india")
              }
            >
              <option value="india">India</option>
              <option value="worldwide">Worldwide remote</option>
            </select>
          </label>
          <button className={primary} type="submit">
            Discover
          </button>
        </form>
        {last && (
          <div className="mt-2 flex flex-wrap items-start justify-between gap-x-3">
            {!result && (
              <button
                className={secondary}
                type="button"
                onClick={() => open(last)}
              >
                Open last search
              </button>
            )}
            <details className="max-w-full text-sm">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold text-[#006556] hover:underline">
                Search history · {history.length}
              </summary>
              <p className="max-w-prose text-[#50625c]">
                Recent requests in this tab, newest first. Opening a saved
                search never contacts providers.
              </p>
              {history.map((id) => (
                <button
                  className="block min-h-11 cursor-pointer text-left font-mono text-xs text-[#006556] hover:underline"
                  type="button"
                  key={id}
                  onClick={() => open(id)}
                >
                  {id}
                  {id === result?.requestId ? " · Current" : ""}
                </button>
              ))}
            </details>
          </div>
        )}
      </fieldset>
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
          preferences={prefs}
          key={result.requestId}
          fitPanel={
            <Fit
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
  );
}
