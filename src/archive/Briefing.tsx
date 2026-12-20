import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Item, Run } from "./api";
import { action as buttonStyle, headingClass, label, warning } from "./styles";

const time = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
  hour12: true,
});
export function local(iso: string | number) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "Unknown" : `${time.format(date)} IST`;
}
export function heading(run: Run) {
  if (run.status === "unavailable") return "Neither feed responded";
  if (!run.shortlist.length) {
    if (run.reviewQueue.length) return "Eligibility needs review";
    return !run.inputCount && run.status === "complete"
      ? "Both feeds returned no listings"
      : "No confirmed matches";
  }
  return `${run.shortlist.length + (run.shortlist.length === 1 ? " opportunity" : " opportunities")} for your class`;
}
export function Feeds({ run }: { run: Run | null }) {
  return (
    <div className="col-span-full flex items-start justify-between gap-2 text-sm text-[#50625c] sm:items-center sm:justify-start sm:gap-6 xl:col-span-1 xl:block xl:[&>div]:border-b xl:[&>div]:border-[#d7ded8] xl:[&>div]:py-4">
      <h2 className={`${label} hidden sm:block xl:mb-2`}>Sources</h2>
      {["A", "B"].map((id) => {
        const failure = run?.feedErrors.find((e) => e.feed === id);
        const count = run?.records.filter(
          (r) =>
            r.key.startsWith(`${id}:`) ||
            r.key.startsWith(`missing:${id}:`) ||
            r.key.replace(/^collision:\d+:/, "").startsWith(`${id}:`),
        ).length;
        return (
          <div key={id} className={failure ? "text-[#a1282c]" : ""}>
            <strong className="mb-1 block">
              <span
                aria-hidden="true"
                className={
                  failure
                    ? "mr-2 inline-block size-2 rounded-full bg-current"
                    : "mr-2 inline-block size-2 rounded-full bg-[#006556]"
                }
              />
              {id === "A" ? "Official feed" : "Community feed"}
            </strong>
            <div>
              {failure
                ? `Unavailable · ${failure.retries + 1} attempts`
                : run
                  ? `Available · ${count} received`
                  : "Awaiting run"}
            </div>
          </div>
        );
      })}
    </div>
  );
}
function Facts({ item }: { item: Item }) {
  return (
    <div className="min-w-0 pt-5 [&_p]:mb-3.5 [&_p]:text-[#50625c]">
      <div className={label}>
        {item.sourceId ?? item.key} · {item.action}
      </div>
      <h3 className="mt-2 text-lg font-semibold">
        {item.title ?? "Unknown title"}
      </h3>
      <p>{item.organizer}</p>
      <p>{item.reason ?? item.whyItFits}</p>
      <dl>
        {item.evidence
          .filter((e) => e.key === item.key)
          .map((e) => (
            <div key={e.field}>
              <dt className="font-semibold capitalize">{e.field}</dt>
              <dd className="mb-2">{e.observed ?? "Unknown"}</dd>
            </div>
          ))}
      </dl>
      {item.contributions?.map((c) => (
        <div className="mb-3 flex gap-2 [&_strong]:text-[#006556]" key={c.rule}>
          <strong>+{c.points}</strong>
          {c.reason}
        </div>
      ))}
      <div className="text-sm text-[#50625c]">Sample link</div>
      <code>{item.sourceUrl ?? "Unknown"}</code>
    </div>
  );
}
export function Sheet({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = ref.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog
      className="m-auto h-dvh max-h-dvh w-full max-w-full overflow-y-auto bg-white px-4 pb-5 text-[#172724] backdrop:bg-[#0e26237a] motion-safe:transition-[opacity,translate] motion-safe:duration-180 motion-safe:starting:translate-y-3 motion-safe:starting:opacity-0 sm:h-auto sm:max-h-[90dvh] sm:w-[94vw] sm:max-w-[820px] sm:rounded-xl sm:px-6 sm:pb-6"
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="sticky top-0 flex flex-wrap items-center justify-between gap-4 border-b border-[#d7ded8] bg-white py-3">
        <h2 className="text-[19px] font-semibold tracking-tight">{title}</h2>
        <button className={buttonStyle} type="button" onClick={close}>
          Close ×
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Output({ run }: { run: Run }) {
  const [note, setNote] = useState("");
  const text = JSON.stringify(run, null, 2);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setNote("Copied");
    } catch {
      setNote("Copy unavailable. Select the text below.");
    }
  }
  return (
    <>
      <button className={buttonStyle} type="button" onClick={copy}>
        Copy JSON
      </button>
      <a
        className="inline-flex min-h-11 items-center rounded-lg p-2 text-[15px] font-semibold text-[#006556] hover:bg-[#e1f2ec]"
        href={`data:application/json;charset=utf-8,${encodeURIComponent(text)}`}
        download={`${run.runId}.json`}
      >
        Download
      </a>
      <div role="status">{note}</div>
      <pre className="text-sm whitespace-pre-wrap">{text}</pre>
    </>
  );
}
export function Evidence({ run, item }: { run: Run; item: Item }) {
  const matches = run.records.filter((r) => r.canonicalId === item.canonicalId);
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-5">
      {matches.map((r) => (
        <Facts key={r.key} item={r} />
      ))}
    </div>
  );
}
const groups = ["shortlisted", "held", "excluded", "merged"] as const;
export function Briefing({
  run,
  inspect,
  review,
}: {
  run: Run;
  inspect: (item: Item) => void;
  review: () => void;
}) {
  const [filter, setFilter] = useState<Item["action"] | null>(null);
  return (
    <>
      <div className="min-w-0">
        <h1 className={headingClass}>{heading(run)}</h1>
        {run.status === "unavailable" ? (
          <p>
            We couldn’t prepare a briefing. Check the source errors or open a
            saved run.
          </p>
        ) : null}
        {run.status === "partial" ? (
          <p className={warning}>Partial results · 1 of 2 feeds available</p>
        ) : null}
        <ol>
          {run.shortlist.map((item, i) => {
            const count = run.records.filter(
              (m) => m.canonicalId === item.canonicalId,
            ).length;
            return (
              <li
                className="grid grid-cols-1 border-t border-[#d7ded8] py-4 sm:grid-cols-[34px_minmax(0,1fr)] sm:gap-2.5"
                key={item.key}
              >
                <div className="text-base font-medium text-[#006556] sm:text-xl sm:leading-[44px]">
                  {String(i + 1).padStart(2, "0")}
                </div>
                <div>
                  <button
                    type="button"
                    className="min-h-11 cursor-pointer rounded-lg py-2 text-left text-[19px] leading-snug font-semibold tracking-tight hover:underline"
                    onClick={() => inspect(item)}
                  >
                    {item.title}
                  </button>
                  <p className="text-[#50625c]">
                    {item.organizer} · Closes{" "}
                    {item.deadline ? local(item.deadline) : "Unknown"}
                  </p>
                  <p className="mt-4">{item.whyItFits}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 [&_button:first-child]:pl-0 [&_strong]:text-sm [&_strong]:text-[#006556] sm:[&_strong]:ml-auto">
                    <button
                      className={buttonStyle}
                      type="button"
                      onClick={() => inspect(item)}
                    >
                      Why it fits
                    </button>
                    <button
                      className={buttonStyle}
                      type="button"
                      onClick={() => inspect(item)}
                    >
                      {count === 1 ? "View sample listing" : `${count} sources`}
                    </button>
                    <strong>{item.fitScore} / 100</strong>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        {run.reviewQueue.length > 0 && (
          <div className="rounded-lg bg-[#fff1d6] px-5 py-3 [&_span]:block [&_span]:text-sm [&_span]:text-[#804600]">
            <span>Needs review</span>
            <button
              className="min-h-11 cursor-pointer text-left text-[15px] font-semibold text-[#006556] hover:underline"
              type="button"
              onClick={review}
            >
              {run.reviewQueue[0]?.question} →
            </button>
          </div>
        )}
        {run.digest && (
          <details className="mt-3">
            <summary className="min-h-11 cursor-pointer rounded-lg p-2 text-[15px] font-semibold text-[#006556] hover:bg-[#e1f2ec]">
              Read digest
            </summary>
            <p className="whitespace-pre-wrap text-[#50625c]">{run.digest}</p>
          </details>
        )}
      </div>
      {run.status !== "unavailable" && (
        <aside className="min-w-0 rounded-xl border border-[#d7ded8] bg-white p-6 [&_p]:mt-2 [&_p]:mb-4 [&_p]:text-[#50625c]">
          <h2 className="text-[19px] font-semibold tracking-tight">
            Decisions
          </h2>
          <p>
            {run.inputCount} received · {run.distinctCount} distinct
          </p>
          {groups.map((action) => {
            const rows = run.records.filter((r) => r.action === action);
            const open = filter === action;
            return (
              <div key={action}>
                <button
                  type="button"
                  className="flex w-full cursor-pointer items-center gap-3 border-t border-[#d7ded8] px-1 py-3.5 text-left text-[15px] font-semibold text-[#006556] enabled:hover:bg-[#e1f2ec] disabled:cursor-default disabled:text-[#50625c] [&_strong]:text-lg [&_span]:ml-auto"
                  disabled={!rows.length}
                  aria-expanded={open}
                  onClick={() => setFilter(open ? null : action)}
                >
                  <strong>{rows.length}</strong> {action}
                  <span aria-hidden="true">{open ? "−" : "+"}</span>
                </button>
                {open &&
                  rows.map((row) => (
                    <button
                      className="block w-full cursor-pointer border-t border-[#d7ded8] px-1 py-3.5 text-left text-[15px] text-[#006556] hover:bg-[#e1f2ec] [&_span]:block [&_span]:text-[#50625c]"
                      type="button"
                      key={row.key}
                      onClick={() => inspect(row)}
                    >
                      <strong>
                        {row.sourceId} · {row.organizer}
                      </strong>
                      <span>{row.reason ?? row.whyItFits}</span>
                    </button>
                  ))}
              </div>
            );
          })}
        </aside>
      )}
    </>
  );
}
