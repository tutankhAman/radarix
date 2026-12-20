import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Progress } from "../lib/live";

const checks = [
  ["Connect", "Connecting to Xpectrum"],
  ["Sources", "Collecting listings"],
  ["Normalize", "Standardizing listings"],
  ["Merge", "Merging duplicates"],
  ["Deadline", "Checking deadlines"],
  ["Eligibility", "Checking eligibility"],
  ["Review", "Flagging open questions"],
  ["Score", "Scoring matches"],
  ["Rank", "Ranking opportunities"],
  ["Finish", "Preparing your results"],
] as const;

export function Scan({ progress }: { progress: Progress | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [slow, setSlow] = useState(false);
  const steps = progress?.steps ?? [];
  const feeds = (["Feed A", "Feed B"] as const).map((stage) =>
    steps.find((s) => s.stage === stage),
  );
  const latest = steps.at(-1);
  const index = !progress
    ? 0
    : Math.max(
        1,
        checks.findIndex(([stage]) => stage === latest?.stage) + 1,
        feeds.every(Boolean) ? 2 : 1,
      );
  const current = checks[index];
  useLayoutEffect(() => {
    const node = dialog.current;
    if (!node) return;
    const old = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    node.showModal();
    return () => {
      node.close();
      document.documentElement.style.overflow = old;
    };
  }, []);
  useEffect(() => {
    setSlow(false);
    const timer = setTimeout(() => setSlow(true), latest ? 8000 : 12000);
    return () => clearTimeout(timer);
  }, [latest]);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="scan-heading"
      onCancel={(e) => e.preventDefault()}
      className="fixed inset-0 isolate m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-white/55 font-['DM_Sans',sans-serif] text-[#111b22] outline-none backdrop:bg-white/35 backdrop:backdrop-blur-sm"
    >
      <div className="relative isolate flex min-h-full flex-col items-center justify-center overflow-hidden px-4 py-6 text-center [--step:3.4rem] max-[420px]:[--step:3rem] [@media(max-height:630px)]:[--step:2.5rem]">
        <img
          src="/radarix-mist.webp"
          alt=""
          className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[88%] w-full object-cover opacity-65 mask-t-from-0% mask-t-to-95%"
        />
        <div className="relative mb-6 grid size-16 place-items-center rounded-full bg-white shadow-[0_8px_32px_#697ab92b] ring-1 ring-white/80 [@media(max-height:630px)]:hidden">
          <span className="absolute -inset-2 rounded-full border border-white motion-safe:animate-[ping_2.8s_ease-out_infinite]" />
          <img alt="" src="/radarix-icon.svg" width="32" height="32" />
        </div>
        <h1
          id="scan-heading"
          className="text-[clamp(1.9rem,4vw,3.4rem)] leading-[1.04] font-semibold tracking-[-.043em] text-balance"
        >
          Preparing your shortlist
        </h1>
        <p className="mt-3 text-sm font-medium text-[#43505c]">
          {slow
            ? "Still working. You can leave this tab open."
            : "Campus radar · Synthetic discovery"}
        </p>
        <div className="relative my-[clamp(.75rem,4vh,2.5rem)] h-[calc(5*var(--step))] w-full max-w-[410px] overflow-hidden [mask-image:linear-gradient(transparent,black_32%,black_68%,transparent)]">
          <div
            aria-hidden
            className="absolute inset-x-0 top-[40%] h-1/5 rounded-full border border-white/90 bg-white/80 shadow-[0_5px_28px_#53599012]"
          />
          <ol
            className="relative motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-[cubic-bezier(.22,1,.36,1)]"
            style={{
              transform: `translateY(calc(${2 - index} * var(--step)))`,
            }}
          >
            {checks.map(([key, title], i) => {
              const active = i === index;
              const failed =
                key === "Sources"
                  ? feeds.some((f) => f?.status === "exception")
                  : steps.some(
                      (s) => s.stage === key && s.status === "exception",
                    );
              const finished =
                key === "Connect"
                  ? !!progress
                  : key === "Sources"
                    ? feeds.every(Boolean)
                    : steps.some((s) => s.stage === key);
              return (
                <li
                  key={key}
                  aria-current={active ? "step" : undefined}
                  className={`flex h-(--step) items-center gap-3 px-[7%] text-left text-[15px] max-[360px]:text-[13px] tracking-[-.025em] motion-safe:transition-colors sm:text-lg ${active ? "font-semibold text-[#101920]" : "font-medium text-[#465360]"}`}
                >
                  {active ? (
                    <LoaderCircle
                      aria-hidden
                      size={20}
                      className="motion-safe:animate-spin"
                    />
                  ) : failed ? (
                    <CircleAlert
                      aria-label="Unavailable"
                      size={20}
                      className="text-amber-800"
                    />
                  ) : finished ? (
                    <CircleCheck
                      aria-label="Complete"
                      size={20}
                      className="text-teal-800"
                    />
                  ) : (
                    <span className="mx-1 size-3 rounded-full border border-current" />
                  )}
                  {title}
                  {active && (
                    <span className="ml-auto text-xs font-medium tracking-normal text-slate-600 tabular-nums">
                      {i + 1} / {checks.length}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
        <div className="flex w-full max-w-[386px] items-center justify-around text-sm">
          {feeds.map((feed, i) => (
            <div
              key={i === 0 ? "official" : "community"}
              className="flex-1 border-black/10 first:border-r"
            >
              <p className="text-[13px] font-medium text-[#3d4955]">
                {i === 0 ? "Official feed" : "Community feed"}
              </p>
              <p className="mt-1 font-semibold tracking-tight tabular-nums">
                {!feed
                  ? "Pending"
                  : feed.status === "exception"
                    ? "Unavailable"
                    : feed.count === undefined
                      ? "Received"
                      : `${feed.count} received`}
              </p>
            </div>
          ))}
        </div>
        <p role="status" className="sr-only">
          {current?.[1]}
          {latest?.status === "exception" ? " · A check was unavailable" : ""}
        </p>
      </div>
    </dialog>
  );
}
