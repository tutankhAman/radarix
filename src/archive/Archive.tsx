import { type SubmitEvent, useRef, useState } from "react";
import { scenarios } from "../contracts/feed";
import type { Progress } from "../lib/live";
import {
  AccessDenied,
  call,
  type Item,
  list,
  Problem,
  type Reply,
  type Run,
  remember,
} from "./api";
import {
  Briefing,
  Evidence,
  Feeds,
  heading,
  local,
  Output,
  Sheet,
} from "./Briefing";
import { Comparison, Live } from "./Live";
import { useNavigation, type View } from "./navigation";
import { action, field, headingClass, label, primary, warning } from "./styles";

const selectStyle = `${field} cursor-pointer appearance-none bg-[url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2016%2016'%3E%3Cpath%20d='M3%206L8%2011L13%206'%20fill='none'%20stroke='%23006556'%20stroke-width='2'/%3E%3C/svg%3E")] bg-size-[16px] bg-position-[right_12px_center] bg-no-repeat pr-10 forced-colors:appearance-auto`;
const names: Record<(typeof scenarios)[number], string> = {
  "morning-five": "Morning five · 2027",
  "class-2028": "Morning five · 2028",
  "missing-eligibility": "Missing eligibility",
  "multiple-match": "Multiple matches",
  "feed-a-down": "Official feed down",
  "feed-b-down": "Community feed down",
  "both-down": "Both feeds down",
  empty: "Empty feeds",
};

function Changes({
  run,
  original,
  open,
}: {
  run: Run;
  original: Run | null;
  open: (id: string) => void;
}) {
  const id = run.parentRunId;
  if (!id) return null;
  const previous = original?.runId === id ? original : null;
  return (
    <div className="my-4 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-[#e1f2ec] px-5 py-4 motion-safe:starting:bg-[#b3e4d3] motion-safe:transition-colors motion-safe:duration-600">
      <div>
        <strong>Rechecked with evidence</strong>
        {previous?.reviewQueue.map((old) => {
          const after = run.records.find((r) => r.key === old.key);
          if (!after) return null;
          const rank = run.shortlist.findIndex((r) => r.key === old.key);
          return (
            <div key={old.key}>
              <p>
                {old.sourceId} · {after.organizer} · Eligibility{" "}
                {old.eligibility ?? "unknown"} →{" "}
                {after.eligibility ?? "unknown"}
              </p>
              <strong>
                Held →{" "}
                {rank >= 0 ? `Shortlisted · Rank ${rank + 1}` : after.action}
              </strong>
              <p>{after.reason}</p>
            </div>
          );
        })}
      </div>
      <button className={action} type="button" onClick={() => open(id)}>
        Open original
      </button>
    </div>
  );
}

function Review({
  run,
  inspect,
  save,
  child,
  open,
}: {
  run: Run;
  inspect: (r: Item) => void;
  save: (value: string, evidence: string) => void;
  child?: string | undefined;
  open: (id: string) => void;
}) {
  const [error, setError] = useState("");
  function send(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const evidence = String(data.get("evidence")).trim();
    if (evidence.length < 8) {
      setError("Enter at least eight characters of evidence.");
      return;
    }
    setError("");
    save(String(data.get("year")), evidence);
  }
  return (
    <div className="min-w-0 [&_p]:text-[#50625c]">
      <h1 className={headingClass}>Review</h1>
      {!run.reviewQueue.length && <p>No records held in this run.</p>}
      {run.reviewQueue.map((row) => (
        <div key={row.key}>
          <h2 className="mb-2 text-[19px] font-semibold tracking-tight">
            {row.question}
          </h2>
          <p>
            {row.organizer} · {row.title}
          </p>
          <p>
            {row.sourceId} · Eligibility {row.eligibility ?? "unknown"}
          </p>
          <button className={action} type="button" onClick={() => inspect(row)}>
            View evidence
          </button>
          {child ? (
            <button
              className={action}
              type="button"
              onClick={() => open(child)}
            >
              Compare versions →
            </button>
          ) : row.key === "B:B-202" &&
            run.caseId === "morning-five" &&
            run.archiveStatus === "saved" &&
            !run.parentRunId ? (
            <form
              className="mt-4 grid max-w-[600px] gap-3.5 text-sm [&_label]:font-semibold"
              onSubmit={send}
            >
              <label>
                Graduation year
                <select
                  className={selectStyle}
                  required
                  name="year"
                  defaultValue=""
                >
                  <option value="" disabled>
                    Choose a year
                  </option>
                  <option>2027</option>
                  <option>2028</option>
                </select>
              </label>
              <label>
                Evidence reference
                <textarea
                  className={field}
                  required
                  name="evidence"
                  rows={3}
                  minLength={8}
                  maxLength={500}
                  aria-describedby="ar-guide"
                />
              </label>
              <p id="ar-guide">
                Describe what the organizer confirmed and where. Use only
                synthetic details, 8–500 characters.
              </p>
              {error && <p role="alert">{error}</p>}
              <button type="submit" className={primary}>
                Save evidence and recheck
              </button>
              <p>
                The original stays in History. A new run will show what changed.
              </p>
            </form>
          ) : (
            <p>
              Evidence edits are available on saved Morning five runs for 2027.
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

function Mark() {
  return (
    <svg
      aria-hidden="true"
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <circle cx="16" cy="16" r="14" />
      <path d="M8 16a8 8 0 1 0 8-8M16 16 26 6" />
      <circle cx="16" cy="16" r="2" fill="currentColor" />
    </svg>
  );
}
export function Archive() {
  const [entries, setEntries] = useState(list);
  const [reply, setReply] = useState<Reply | null>(null);
  const [original, setOriginal] = useState<Run | null>(null);
  const [view, setView] = useState<"Briefing" | "Review" | "History">(
    "Briefing",
  );
  const [sheet, setSheet] = useState<Item | "json" | null>(null);
  const [busy, setBusy] = useState("");
  const [interrupted, setInterrupted] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [baseline, setBaseline] = useState<Run | null>(null);
  const [animate, setAnimate] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const token = useRef("");
  const pending = useRef(new Map<string, string>());
  const password = useRef<HTMLInputElement>(null);
  const run = reply?.result ?? null;
  const newest = entries[0];
  const child = entries.find((e) => e.parentRunId === run?.runId);
  const navigation = useNavigation((destination) => {
    setAnimate(false);
    setReply(destination.reply);
    setView(destination.view);
    setSheet(destination.sheet);
    setBaseline(destination.baseline);
    setOriginal(destination.original);
    setError("");
    setMessage("");
  });
  function navigate(section: View, item: Item | "json" | null = null) {
    navigation.push({ view: section, sheet: item, reply, baseline, original });
    setView(section);
    setSheet(item);
  }
  const inspect = (item: Item) => navigate(view, item);
  async function execute(task: Parameters<typeof call>[1], compare = false) {
    if (busy) return;
    if (!signedIn) {
      const value = password.current?.value.trim();
      if (!value) {
        password.current?.focus();
        password.current?.reportValidity();
        return;
      }
      token.current = value;
    }
    setError("");
    setMessage("");
    let activeRun: string | null = null;
    setInterrupted(null);
    setBusy(
      {
        load: "Opening saved run…",
        start: "Checking the official and community feeds…",
        review: "Rechecking eligibility…",
        retry: "Saving result…",
      }[task.kind],
    );
    try {
      let key: string | undefined;
      if (task.kind === "start" || task.kind === "review") {
        key = JSON.stringify({ ...task, requestId: undefined });
        const requestId = pending.current.get(key) ?? task.requestId;
        pending.current.set(key, requestId);
        task = { ...task, requestId };
      }
      const response = await call(token.current, task, (state) => {
        activeRun = state.runId;
        setProgress(state);
      });
      if (key) pending.current.delete(key);
      if (task.kind === "load")
        for (const [identity, id] of pending.current)
          if (id === response.result.requestId)
            pending.current.delete(identity);
      const next = response.result;
      setAnimate(task.kind === "start" || task.kind === "review");
      const comparison = compare
        ? run
        : task.kind === "retry"
          ? baseline
          : null;
      let parent: Run | null = null;
      if (next.parentRunId) {
        if (run?.runId === next.parentRunId) parent = run;
        else if (original?.runId === next.parentRunId) parent = original;
        else
          try {
            parent = (
              await call(token.current, {
                kind: "load",
                runId: next.parentRunId,
              })
            ).result;
          } catch {
            setError(
              "Couldn’t open the original for comparison. The revised result is available below.",
            );
          }
      }
      setOriginal(parent);
      navigation.push({
        view: "Briefing",
        sheet: null,
        reply: response,
        baseline: comparison,
        original: parent,
      });
      setBaseline(comparison);
      setReply(response);
      setSignedIn(true);
      setView("Briefing");
      setSheet(null);
      setMessage(heading(next));
      window.scrollTo(0, 0);
      if (next.archiveStatus === "saved") {
        try {
          setEntries(remember(next, entries));
        } catch {
          setError(
            "The run was saved, but this tab couldn’t update History. Download JSON for your records.",
          );
        }
      }
    } catch (e) {
      setInterrupted(activeRun);
      if (e instanceof AccessDenied) {
        navigation.clear();
        token.current = "";
        setSignedIn(false);
      }
      setError(
        e instanceof Problem
          ? e.message
          : "We lost the connection. Try the same request again to recover its result.",
      );
    } finally {
      setProgress(null);
      setBusy("");
    }
  }
  const open = (runId: string) => execute({ kind: "load", runId });
  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (newest && !run && e.nativeEvent.submitter?.id !== "ar-run") {
      open(newest.runId);
      return;
    }
    execute({
      kind: "start",
      caseId: String(data.get("scenario")),
      requestId: crypto.randomUUID(),
    });
  }
  return (
    <main className="archive mx-auto min-h-dvh max-w-[1440px] bg-[#f7f7f2] px-4 pb-16 font-sans text-base text-[#172724] tabular-nums wrap-anywhere min-[960px]:px-12 [&_:focus-visible]:outline-3 [&_:focus-visible]:outline-offset-3 [&_:focus-visible]:outline-[#1958c7]">
      <a
        href="#ar-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:bg-white focus:p-2"
      >
        Skip to briefing
      </a>
      <fieldset className="min-w-0" disabled={!!busy}>
        <div className="flex min-h-[68px] flex-wrap items-center gap-2 border-b border-[#d7ded8] pt-2.5 min-[960px]:gap-4 min-[960px]:pt-0">
          <div className="mr-auto flex items-center gap-2.5 text-[19px] font-bold tracking-[-0.04em] min-[960px]:mr-7 [&_svg]:text-[#006556]">
            <Mark />
            Opportunity Radar
          </div>
          <nav
            className="order-3 mr-auto flex w-full min-[960px]:order-none min-[960px]:w-auto min-[960px]:gap-2"
            aria-label="Workspace"
          >
            {(["Briefing", "Review", "History"] as const).map((name) => (
              <button
                type="button"
                key={name}
                className="min-h-11 cursor-pointer rounded-md px-3.5 py-2.5 text-[15px] font-semibold text-[#006556] enabled:hover:bg-[#e1f2ec] aria-[current=page]:bg-[#e1f2ec] aria-[current=page]:inset-shadow-[0_-2px_#006556] disabled:cursor-default disabled:text-[#50625c]"
                aria-current={name === view ? "page" : undefined}
                disabled={name === "Review" && !run}
                onClick={() => navigate(name)}
              >
                {name}
              </button>
            ))}
          </nav>
          {!busy && (
            <a
              href="/discover"
              className="inline-flex min-h-11 items-center rounded-md px-2 text-[15px] font-semibold text-[#006556] underline underline-offset-4 hover:bg-[#e1f2ec]"
            >
              Live discovery
            </a>
          )}
          {signedIn ? (
            <button
              className={action}
              type="button"
              onClick={() => {
                navigation.clear();
                pending.current.clear();
                setBaseline(null);
                token.current = "";
                setSignedIn(false);
                setReply(null);
                setOriginal(null);
                setView("Briefing");
                setError("");
                setMessage("");
              }}
            >
              Lock
            </button>
          ) : (
            <div className="hidden text-sm text-[#50625c] min-[960px]:block">
              Operator access
            </div>
          )}
        </div>
        <div className="flex min-h-[52px] flex-wrap items-center gap-x-4 gap-y-2 py-1 text-sm text-[#50625c] [&>div]:mr-auto [&>strong]:text-[#006556]">
          <div>
            Synthetic data ·{" "}
            {run ? local(run.referenceTime) : "18 Dec 2026 · 09:00 IST"}{" "}
            {run && ` · ${run.profileId.replace("class-", "Class of ")}`}
          </div>
          <a
            className={action}
            href="https://cloud.xpectrum.dev/agents/99fb6110-872e-4d62-9a92-b8ced8190ac7/flow"
            target="_blank"
            rel="noreferrer"
          >
            Inspect Xpectrum flow ↗
          </a>
          {run && (
            <>
              <strong>
                {run.archiveStatus === "saved" ? "Saved run" : "Unsaved"}
              </strong>
              <button
                className={action}
                type="button"
                onClick={() => navigate(view, "json")}
              >
                View JSON
              </button>
            </>
          )}
        </div>
        {!run && view === "Briefing" && (
          <div className="mx-auto flex max-w-[960px] items-center justify-between gap-4 py-6 min-[960px]:pt-[clamp(48px,11vh,132px)] min-[960px]:pb-10">
            <div>
              <div className={label}>Morning briefing</div>
              <h1 className="my-4 max-w-[15ch] font-[Georgia,serif] text-[clamp(40px,5.5vw,74px)] leading-none tracking-[-0.055em]">
                {newest
                  ? "Your saved briefing"
                  : "See what qualifies for your class"}
              </h1>
              <p className="max-w-[50ch] text-[#50625c] sm:text-lg">
                {newest
                  ? "Reopen the latest result in this tab without running the workflow again."
                  : "Check the official and community feeds for opportunities, then trace each decision to its source."}
              </p>
            </div>
            <div
              className="hidden aspect-square w-[26%] shrink-0 place-items-center rounded-full bg-[repeating-radial-gradient(circle,#00655630_0_1px,transparent_1px_24px),conic-gradient(from_45deg,transparent_0_70%,#00655629)] sm:grid [&_svg]:size-3/4 [&_svg]:stroke-[0.3] [&_svg]:text-[#006556]"
              aria-hidden="true"
            >
              <Mark />
            </div>
          </div>
        )}
        <form
          className={
            signedIn
              ? "grid grid-cols-1 items-end gap-2.5 text-sm font-semibold sm:flex sm:gap-4"
              : "mx-auto grid max-w-[960px] grid-cols-1 items-end gap-2.5 rounded-xl border border-[#d7ded8] bg-white p-4 text-sm font-semibold sm:grid-cols-2 sm:gap-4 min-[960px]:flex min-[960px]:p-7 min-[960px]:[&_label]:min-w-0 min-[960px]:[&_label]:flex-1"
          }
          onSubmit={submit}
        >
          {!signedIn && (
            <label>
              Operator token
              <input
                className={field}
                ref={password}
                autoComplete="off"
                type="password"
                required
                placeholder="Enter token"
              />
            </label>
          )}
          <label
            className={
              signedIn
                ? "mr-auto w-full sm:flex sm:w-auto sm:items-center sm:gap-3"
                : ""
            }
          >
            Next scenario
            <select
              className={
                signedIn ? `${selectStyle} sm:mt-0 sm:w-auto` : selectStyle
              }
              name="scenario"
            >
              {scenarios.map((id) => (
                <option key={id} value={id}>
                  {names[id]}
                </option>
              ))}
            </select>
          </label>
          {newest && !run && (
            <button type="submit" className={primary}>
              Open saved run
            </button>
          )}
          {run?.caseId === "morning-five" && run.archiveStatus === "saved" && (
            <button
              className={action}
              type="button"
              onClick={() =>
                execute(
                  {
                    kind: "start",
                    caseId: "class-2028",
                    requestId: crypto.randomUUID(),
                  },
                  true,
                )
              }
            >
              Run comparison · 2028
            </button>
          )}
          <button
            id="ar-run"
            type="submit"
            className={newest && !run ? action : primary}
          >
            {busy ? "Running…" : "Run radar"}
          </button>
        </form>
        <div
          className={
            busy ? "my-4 rounded-lg bg-[#e1f2ec] px-5 py-4" : "sr-only"
          }
          role="status"
        >
          {progress ? (
            <Live key={progress.runId} progress={progress} />
          ) : (
            busy || message
          )}
        </div>
        {error && (
          <div
            role="alert"
            className="my-4 rounded-lg bg-[#fceae8] px-5 py-4 text-[#a1282c]"
          >
            {error}
            {interrupted && (
              <button
                type="button"
                className={action}
                onClick={() => open(interrupted)}
              >
                Check saved result
              </button>
            )}
          </div>
        )}
        {busy && run && <strong>Previous run</strong>}
        {run && run.archiveStatus === "unsaved" && (
          <div className={warning}>
            Results are available here, but history wasn’t updated. Download
            JSON before leaving.
            {reply?.retryToken && (
              <button
                className={action}
                type="button"
                onClick={() => {
                  if (reply.retryToken)
                    execute({
                      kind: "retry",
                      requestId: run.requestId,
                      retryToken: reply.retryToken,
                    });
                }}
              >
                Retry save
              </button>
            )}
          </div>
        )}
        <div id="ar-content" tabIndex={-1}>
          {view === "History" ? (
            <div className="mx-auto mt-9 max-w-[960px] text-[#172724] [&_p]:text-[#50625c]">
              <h1 className={headingClass}>History</h1>
              <p>
                Saved runs opened in this tab. Reopening a result uses no
                workflow credits.
              </p>
              {entries.map((entry) => (
                <button
                  className="mt-3 grid w-full cursor-pointer grid-cols-1 gap-2 rounded-lg border border-[#d7ded8] bg-white p-4 text-left text-[15px] text-[#006556] enabled:hover:bg-[#e1f2ec] sm:grid-cols-2 [&_span]:text-[#50625c]"
                  key={entry.runId}
                  type="button"
                  onClick={() => open(entry.runId)}
                >
                  <strong>
                    {entry.caseId} ·{" "}
                    {entry.parentRunId ? "Revised" : "Original"}
                  </strong>
                  <span>
                    {entry.profileId} · {entry.status} · {entry.count}{" "}
                    shortlisted
                  </span>
                  <span>Opened {local(entry.opened)}</span>
                  <code>{entry.runId}</code>
                </button>
              ))}
              {!entries.length && <p>There are no saved runs yet.</p>}
            </div>
          ) : (
            run && (
              <>
                {baseline && run.caseId === "class-2028" && (
                  <Comparison
                    before={baseline}
                    after={run}
                    open={() => open(baseline.runId)}
                  />
                )}
                <Changes run={run} original={original} open={open} />
                <div className="mt-5 grid grid-cols-1 items-start gap-6 sm:mt-9 min-[960px]:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[208px_minmax(0,1fr)_30%]">
                  <Feeds run={run} />
                  {view === "Briefing" ? (
                    <Briefing
                      animate={animate && !busy}
                      key={run.runId}
                      run={run}
                      inspect={inspect}
                      review={() => navigate("Review")}
                    />
                  ) : (
                    <Review
                      key={run.runId}
                      run={run}
                      inspect={inspect}
                      open={open}
                      child={child?.runId}
                      save={(value, evidence) =>
                        execute({
                          kind: "review",
                          key: "B:B-202",
                          parentRunId: run.runId,
                          requestId: crypto.randomUUID(),
                          value,
                          evidence,
                        })
                      }
                    />
                  )}
                </div>
              </>
            )
          )}
        </div>
      </fieldset>
      {sheet && run && (
        <Sheet
          title={sheet === "json" ? "Run output" : "Source evidence"}
          close={() => history.back()}
        >
          {sheet === "json" ? (
            <Output run={run} />
          ) : (
            <Evidence item={sheet} run={run} />
          )}
        </Sheet>
      )}
    </main>
  );
}
