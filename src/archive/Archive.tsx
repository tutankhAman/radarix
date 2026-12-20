import { type SubmitEvent, useRef, useState } from "react";
import "@fontsource-variable/dm-sans";
import {
  ArrowUpRight,
  FileSearch,
  GitCompare,
  Layers3,
  ListChecks,
} from "lucide-react";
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
import { action, field, headingClass, warning } from "./styles";

const primary =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#111d20] px-6 py-3 text-sm font-semibold text-white shadow-sm enabled:cursor-pointer enabled:hover:bg-[#26423c] disabled:opacity-60";
const selectStyle = `${field} cursor-pointer appearance-none bg-[url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2016%2016'%3E%3Cpath%20d='M3%206L8%2011L13%206'%20fill='none'%20stroke='%23006556'%20stroke-width='2'/%3E%3C/svg%3E")] bg-size-[16px] bg-position-[right_12px_center] bg-no-repeat pr-10 forced-colors:appearance-auto`;
const names: Record<(typeof scenarios)[number], string> = {
  "morning-five": "Morning five · 2027",
  "class-2028": "Morning five · 2028",
  "missing-eligibility": "Missing eligibility",
  "multiple-match": "Campus roundup · 48 listings",
  "feed-a-down": "Official feed down",
  "feed-b-down": "Community feed down",
  "both-down": "Both feeds down",
  empty: "Empty feeds",
};

const guide = [
  {
    icon: ListChecks,
    title: "Run the briefing",
    description:
      "Morning five screens five records from two feeds for the class of 2027.",
    tint: "bg-[#e1f6ed]",
  },
  {
    icon: FileSearch,
    title: "Inspect a decision",
    description: "Open a listing to see its sources, eligibility and score.",
    tint: "bg-[#eee9ff]",
  },
  {
    icon: GitCompare,
    title: "Review and compare",
    description:
      "Update a held record with evidence or compare graduation years.",
    tint: "bg-[#fff0dd]",
  },
];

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
    <div className="min-w-0 rounded-[24px] border border-[#e5e9ec] bg-white p-4 sm:p-7 [&_p]:text-[#50625c]">
      <h1 className={headingClass}>Review</h1>
      {!run.reviewQueue.length && <p>No records held in this run.</p>}
      {run.reviewQueue.map((row) => (
        <div
          key={row.key}
          className="border-t border-[#e5e9ec] py-4 first-of-type:border-none first-of-type:pt-0"
        >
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
              className="mt-2 grid gap-2 sm:gap-3 text-sm [&_label]:font-semibold"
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
                  rows={2}
                  minLength={8}
                  maxLength={500}
                  aria-describedby="ar-guide"
                />
              </label>
              <p id="ar-guide">
                Cite the organizer’s confirmation using fictional details (8–500
                characters).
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

export function Archive() {
  const [scenario, selectScenario] = useState<string>("morning-five");
  const judging = location.pathname === "/judge";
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
  const pending = useRef(new Map<string, string>());
  const run = reply?.result ?? null;
  const newest = judging ? undefined : entries[0];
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
    if (!item && section !== view) window.scrollTo(0, 0);
    setView(section);
    setSheet(item);
  }
  const inspect = (item: Item) => navigate(view, item);
  async function execute(task: Parameters<typeof call>[0], compare = false) {
    if (busy) return;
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
      const response = await call(task, (state) => {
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
              await call({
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
    <main className="archive mx-auto min-h-dvh max-w-[1256px] bg-[#f8faf6] px-4 pb-16 font-['DM_Sans_Variable',sans-serif] text-base [box-shadow:0_0_0_100vmax_#f8faf6] [clip-path:inset(0_-100vmax)] text-[#172724] tabular-nums wrap-anywhere min-[960px]:px-12 [&_:focus-visible]:outline-3 [&_:focus-visible]:outline-offset-3 [&_:focus-visible]:outline-[#1958c7]">
      <a
        href="#ar-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:bg-white focus:p-2"
      >
        Skip to briefing
      </a>
      <fieldset className="min-w-0" disabled={!!busy}>
        <div className="flex min-h-20 flex-wrap items-center gap-2 py-3 sm:gap-4">
          <a
            href="/"
            aria-label="Radarix home"
            className="mr-auto min-[960px]:mr-6"
          >
            <img
              src="/radarix-logo.svg"
              alt=""
              width="112"
              height="29"
              className="w-22 sm:w-28"
            />
            <span className="sr-only">Radarix</span>
          </a>
          <nav
            className="order-3 grid w-full grid-cols-3 rounded-full bg-[#e9eeeb] p-1 ring-1 ring-inset ring-black/5 min-[960px]:order-none min-[960px]:mr-auto min-[960px]:w-auto"
            aria-label="Workspace"
          >
            {(["Briefing", "Review", "History"] as const).map((name) => (
              <button
                type="button"
                key={name}
                className="min-h-11 cursor-pointer rounded-full px-3 text-sm font-semibold text-[#43534f] hover:bg-white/60 aria-[current=page]:bg-white aria-[current=page]:text-[#132521] aria-[current=page]:shadow-sm disabled:cursor-default disabled:text-[#566961] sm:px-6"
                aria-current={name === view ? "page" : undefined}
                disabled={name === "Review" && !run}
                onClick={() => navigate(name)}
              >
                {name}
              </button>
            ))}
          </nav>
          {!busy && judging && (
            <a
              href="/"
              className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline"
            >
              My radar <ArrowUpRight size={15} aria-hidden />
            </a>
          )}
          {!busy && !judging && (
            <a
              href="/discover"
              className="inline-flex min-h-11 items-center rounded-md px-2 text-[15px] font-semibold text-[#006556] underline underline-offset-4 hover:bg-[#e1f2ec]"
            >
              Live discovery
            </a>
          )}
          {run && (
            <button
              className={action}
              type="button"
              onClick={() => {
                navigation.clear();
                pending.current.clear();
                setBaseline(null);
                setReply(null);
                setOriginal(null);
                setView("Briefing");
                setError("");
                setMessage("");
              }}
            >
              Reset
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-1 py-1 text-xs sm:gap-x-3 sm:text-sm text-[#50625c] max-sm:[&>a]:px-1 max-sm:[&>a]:text-xs max-sm:[&_button]:px-1 max-sm:[&_button]:text-xs [&>div]:mr-auto [&>strong]:text-[#006556]">
          <div>
            Synthetic data ·{" "}
            {run ? local(run.referenceTime) : "18 Dec 2026 · 09:00 IST"}{" "}
            {run && ` · ${run.profileId.replace("class-", "Class of ")}`}
          </div>
          <a
            className={action}
            href="https://cloud.xpectrum.dev/import/JBw7X1CafH1JIjtneeam6Q"
            target="_blank"
            rel="noreferrer"
          >
            Import Xpectrum workflow ↗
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
          <section className="relative isolate mt-2 overflow-hidden rounded-[28px] bg-[#e8f3f0] px-6 py-8 sm:px-10 sm:py-12">
            <img
              alt=""
              src="/radarix-mist.webp"
              className="absolute inset-0 -z-10 size-full object-cover"
            />
            <div className="absolute inset-0 -z-10 bg-linear-to-r from-white/85 via-white/65 to-white/20 sm:via-white/45 sm:to-transparent" />
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Layers3 size={18} aria-hidden />
              Morning briefing
            </div>
            <h1 className="my-4 max-w-[16ch] text-balance text-[clamp(34px,5vw,62px)] leading-[1.03] font-medium tracking-[-.058em]">
              {newest
                ? "Your saved briefing"
                : "See what qualifies for your class"}
            </h1>
            <p className="max-w-[46ch] text-sm font-medium text-[#293e46] sm:text-base">
              {newest ? (
                <>
                  Reopen{" "}
                  {names[newest.caseId as keyof typeof names] ?? newest.caseId}{" "}
                  from {local(newest.opened)} without running the workflow
                  again.
                </>
              ) : (
                "Trace every decision in Morning five, or choose Campus roundup to screen 48 listings from two feeds."
              )}
            </p>
          </section>
        )}
        {view === "Briefing" && (
          <form
            className={
              run
                ? "flex flex-wrap items-center justify-between gap-2 rounded-[20px] border border-[#e5e9ec] bg-white p-3 text-sm font-semibold sm:gap-4"
                : "mt-4 flex flex-wrap items-end gap-3 rounded-[24px] border border-[#e5e9ec] bg-white p-5 text-sm font-semibold sm:gap-5 sm:p-6"
            }
            onSubmit={submit}
          >
            <label
              className={
                run
                  ? "mr-auto w-full sm:flex sm:w-auto sm:items-center sm:gap-3"
                  : "w-full sm:min-w-64 sm:flex-1"
              }
            >
              Next scenario
              <select
                className={
                  run ? `${selectStyle} sm:mt-0 sm:w-auto` : selectStyle
                }
                name="scenario"
                value={scenario}
                onChange={(event) => selectScenario(event.target.value)}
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
            {run?.caseId === "morning-five" &&
              run.archiveStatus === "saved" && (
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
              className={newest && !run ? action : `${primary} max-sm:grow`}
            >
              {busy ? "Running…" : "Run radar"}
            </button>
          </form>
        )}
        {!run && view === "Briefing" && !busy && !error && (
          <section
            aria-label="How to evaluate"
            className="mt-4 grid gap-4 sm:grid-cols-3"
          >
            {guide.map(({ title, description, icon: Icon, tint }) => (
              <div
                key={title}
                className="rounded-[24px] border border-[#e5e9ec] bg-white p-5 sm:p-6"
              >
                <div
                  className={`grid size-10 place-items-center rounded-2xl ${tint}`}
                >
                  <Icon size={20} aria-hidden />
                </div>
                <h2 className="mt-4 text-lg font-semibold tracking-tight">
                  {title}
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-[#526360]">
                  {description}
                </p>
              </div>
            ))}
          </section>
        )}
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
            <div className="mx-auto mt-3 max-w-[960px] text-[#172724]">
              <div className="rounded-[24px] bg-[linear-gradient(100deg,#ffffffd9,#ffffff52),url('/radarix-mist.webp')] bg-cover p-6 sm:p-8">
                <h1 className={headingClass}>History</h1>
                <p>
                  Saved runs opened in this tab. Reopening a result uses no
                  workflow credits.
                </p>
              </div>
              {entries.map((entry) => (
                <button
                  className="mt-3 grid w-full cursor-pointer grid-cols-1 gap-2 rounded-[20px] border border-[#e5e9ec] bg-white p-5 text-left text-sm enabled:hover:border-[#9ec8c2] sm:grid-cols-2 sm:p-6 [&_span]:text-[#50625c]"
                  key={entry.runId}
                  type="button"
                  onClick={() => open(entry.runId)}
                >
                  <strong className="text-base tracking-tight">
                    {names[entry.caseId as keyof typeof names] ?? entry.caseId}{" "}
                    · {entry.parentRunId ? "Revised" : "Original"}
                  </strong>
                  <span>
                    {entry.profileId.replace("class-", "Class of ")} ·{" "}
                    {entry.status} · {entry.count} shortlisted
                  </span>
                  <span>Opened {local(entry.opened)}</span>
                  <code className="text-xs text-[#526360]">{entry.runId}</code>
                </button>
              ))}
              {!entries.length && (
                <p className="mt-4 rounded-[20px] border border-[#e5e9ec] bg-white p-6">
                  There are no saved runs yet.{" "}
                  <button
                    className={action}
                    type="button"
                    onClick={() => navigate("Briefing")}
                  >
                    Choose a scenario →
                  </button>
                </p>
              )}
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
                <div
                  className={`mt-4 grid grid-cols-1 items-start gap-4 ${view === "Briefing" ? "min-[960px]:grid-cols-[minmax(0,1fr)_340px]" : "mx-auto max-w-[780px]"}`}
                >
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
