import { ArrowUpRight, CalendarDays, Layers3, X } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import type { Item, Run } from "../archive/api";
import { date, type Match, type SampleDay } from "./model";

export type Panel =
  | { kind: "detail"; entry: Match }
  | { kind: "day"; day: SampleDay }
  | { kind: "history" | "review" | "digest" | "screening" | "profile" };
export function Drawer({
  children,
  close,
  title,
}: {
  children: ReactNode;
  close: () => void;
  title: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    d.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      d.close();
      document.body.style.overflow = old;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-label={title}
      className="fixed inset-0 m-0 ml-auto h-dvh max-h-dvh w-full max-w-[480px] overflow-y-auto overscroll-contain bg-white px-6 pb-10 text-[#15252c] shadow-2xl backdrop:bg-[#0e1c2d]/35 backdrop:backdrop-blur-[3px] motion-safe:transition-transform motion-safe:duration-200 sm:px-8 motion-safe:starting:translate-x-6"
    >
      <div className="sticky top-0 z-10 mb-5 flex items-center justify-between border-b border-slate-200 bg-white py-4">
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        <button
          className="grid size-10 cursor-pointer place-items-center rounded-full bg-slate-100 hover:bg-slate-200"
          type="button"
          aria-label="Close panel"
          onClick={close}
        >
          <X size={19} />
        </button>
      </div>
      <div className="space-y-5 text-sm leading-relaxed wrap-anywhere">
        {children}
      </div>
    </dialog>
  );
}
export function JobDetails({
  entry,
  run,
}: {
  entry: Match;
  run: Run | undefined;
}) {
  const { job, reasons, missing, points } = entry;
  const decision = run?.shortlist.find((r) => r.sourceId === job.id);
  const mirrors = decision
    ? run?.omissions.filter(
        (r) => r.action === "merged" && r.canonicalId === decision.canonicalId,
      )
    : [];
  return (
    <>
      <div>
        <p className="font-semibold text-[#006556]">{job.host}</p>
        <h3 className="mt-1 text-2xl font-semibold tracking-tight">
          {job.title}
        </h3>
        <p className="mt-2 text-slate-600">
          {[job.kind, job.mode, job.city].filter(Boolean).join(" · ")}
        </p>
      </div>
      <div className="space-y-2 rounded-2xl bg-[#f3f6f8] p-4">
        <p className="flex items-center gap-2">
          <CalendarDays size={16} />
          Closes{" "}
          {new Date(job.deadline).toLocaleString("en-GB", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: "Asia/Kolkata",
          })}{" "}
          IST
        </p>
        <p>Eligible graduation years · {job.years}</p>
        <p>Skills · {job.skills.join(", ")}</p>
      </div>
      <section>
        <h4 className="font-bold">Your preferences · {points} points</h4>
        <p>
          {reasons.length
            ? `Matches ${reasons.join(", ")}.`
            : "No explicit preference overlap."}
        </p>
        {missing.length > 0 && (
          <p>Different or unspecified · {missing.join(", ")}</p>
        )}
        <details className="mt-2">
          <summary className="cursor-pointer py-1 font-semibold text-[#006556]">
            How the order works
          </summary>
          <p>
            Fewer unmet preferences come first. Matching role adds 10 points,
            type 7, work mode 4, city 3, each skill 2 and field of study 1.
            Earlier deadlines break ties.
          </p>
        </details>
      </section>
      {decision && (
        <section>
          <h4 className="font-bold">Campus screening · Class of 2027</h4>
          <p>{decision.whyItFits}</p>
          <p>Eligibility · {decision.eligibility ?? "See source evidence"}</p>
          <details>
            <summary className="cursor-pointer py-2 font-semibold text-[#006556]">
              Workflow score · {decision.fitScore}/100
            </summary>
            {decision.contributions?.map((c) => (
              <p key={c.rule}>
                {c.reason} · {c.points} points
              </p>
            ))}
          </details>
        </section>
      )}
      <section>
        <h4 className="mb-1 flex items-center gap-2 font-bold">
          <Layers3 size={16} />
          Source evidence
        </h4>
        <p>
          {job.source === "Practice"
            ? "Practice catalog"
            : job.id.startsWith("A")
              ? "Official feed"
              : "Community feed"}{" "}
          · {job.id}
        </p>
        {mirrors?.map((m) => (
          <p key={m.key}>
            {m.sourceId} merged into {job.id}. {m.reason}
          </p>
        ))}
        {decision?.evidence.map((e) => (
          <p key={e.key + e.field}>
            {e.field} · {e.observed ?? "Unspecified"}
          </p>
        ))}
      </section>
      <p className="rounded-xl border border-slate-200 p-4 text-slate-600">
        Fictional listing for the 18 December simulation. Applications are
        unavailable.
      </p>
    </>
  );
}
export function DaySummary({ day }: { day: SampleDay }) {
  return (
    <>
      <p>
        {day.simulated
          ? "Simulated campus history"
          : "Xpectrum campus snapshot"}{" "}
        · Class of 2027
      </p>
      <h3 className="text-2xl font-semibold tracking-tight">
        {day.matched} campus matches
      </h3>
      <p>
        On {date(day.at)}, {day.raw} listings arrived. Merging{" "}
        {day.raw - day.unique} duplicates left {day.unique} distinct
        opportunities. {day.unique - day.matched} did not enter the shortlist.
      </p>
      {day.unavailable && (
        <p className="rounded-xl bg-amber-50 p-3 text-amber-900">
          Neither campus feed responded. No listings could be screened.
        </p>
      )}
      {day.partial && (
        <p className="rounded-xl bg-amber-50 p-3 text-amber-900">
          A feed was unavailable. This day has partial coverage.
        </p>
      )}
    </>
  );
}
export function Decision({ item }: { item: Item }) {
  return (
    <details className="rounded-2xl border border-slate-200 p-4">
      <summary className="cursor-pointer font-semibold">
        {item.title || item.key} · {item.sourceId}
      </summary>
      <p className="mt-2 text-slate-600">
        {item.organizer} · {item.action}
      </p>
      <p>{item.reason || item.whyItFits}</p>
      {item.question && (
        <p className="mt-2 font-semibold text-[#006556]">{item.question}</p>
      )}
      <p className="mt-2">Eligibility · {item.eligibility || "Not provided"}</p>
      <p>Deadline · {item.deadline || "Not confirmed"}</p>
      {item.evidence.map((e) => (
        <p key={e.key + e.field}>
          {e.field} · {e.observed || "Missing"}
        </p>
      ))}
    </details>
  );
}
export function RunHistory({ log }: { log: { run: Run; opened: number }[] }) {
  return (
    <>
      <p>
        Last five campus runs in this tab. The archive holds saved results and
        reviewer decisions.
      </p>
      {log.map(({ run, opened }) => (
        <details
          key={run.runId}
          className="rounded-2xl border border-slate-200 p-4"
        >
          <summary className="cursor-pointer font-semibold">
            {new Date(opened).toLocaleString()} · {run.status}
          </summary>
          <p className="my-2">
            {run.inputCount} discovered · {run.distinctCount} unique ·{" "}
            {run.shortlist.length} shortlisted · {run.reviewQueue.length} in
            review
          </p>
          <p>
            Run {run.runId} · {run.archiveStatus}
          </p>
          <p className="mt-2 whitespace-pre-wrap">{run.digest}</p>
          <details>
            <summary className="cursor-pointer py-3 font-semibold">
              Inspect JSON
            </summary>
            <pre className="max-h-80 overflow-auto bg-slate-50 p-2 text-xs">
              {JSON.stringify(run, null, 2)}
            </pre>
          </details>
        </details>
      ))}
      <a
        className="inline-flex items-center gap-2 font-semibold text-[#006556]"
        href="/archive"
      >
        Open run archive <ArrowUpRight size={16} />
      </a>
    </>
  );
}
