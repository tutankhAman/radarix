import { useState } from "react";
import { action, primary, warning } from "../archive/styles";
import { rank } from "./catalog";
import type { Saved } from "./profile";

export function Shortlist({
  data,
  edit,
  refresh,
  trySample,
  reset,
}: {
  data: Saved;
  edit: () => void;
  refresh: () => void;
  trySample: () => void;
  reset: () => void;
}) {
  const [limit, more] = useState(8);
  const [forget, ask] = useState(false);
  const { profile, ids, status } = data;
  const results = rank(profile, ids);
  const campus = results.filter((r) => r.job.source === "Campus").length;
  const matching = results.filter((r) => !r.missing.length).length;
  return (
    <main className="mx-auto max-w-[920px] px-5 pt-9 pb-20 sm:pt-14">
      <p className="font-mono text-xs font-semibold tracking-wider text-[#006556] uppercase">
        {data.sample ? "Sample profile" : "Your profile"} · Class of{" "}
        {profile.year}
      </p>
      <h1 className="mt-3 text-[clamp(32px,5vw,52px)] leading-tight font-semibold tracking-[-.05em] wrap-anywhere">
        {profile.name ? `${profile.name}’s` : "Your"} shortlist
      </h1>
      <p className="mt-3 text-[#50625c]">
        Synthetic listings · 18 Dec 2026, 09:00 IST
      </p>
      <div className="my-4 flex flex-wrap items-center gap-2">
        <button type="button" className={primary} onClick={edit}>
          Edit profile
        </button>
        <button type="button" className={action} onClick={refresh}>
          {status === "unavailable" ? "Retry campus run" : "Run radar"}
        </button>
        {data.sample ? (
          <button type="button" className={action} onClick={reset}>
            Exit sample
          </button>
        ) : (
          <>
            <button type="button" className={action} onClick={trySample}>
              Use sample profile
            </button>
            <button
              type="button"
              className={action}
              onClick={() => ask(!forget)}
            >
              Reset profile
            </button>
          </>
        )}
      </div>
      {forget && (
        <div className={warning}>
          Delete your saved profile and clear this shortlist?
          <button type="button" className={action} onClick={reset}>
            Forget profile
          </button>
          <button type="button" className={action} onClick={() => ask(false)}>
            Keep profile
          </button>
        </div>
      )}
      {status === "uncached" && (
        <p className="mb-4 text-sm">
          Your preferences are ready. Run radar to add campus results on this
          device.
        </p>
      )}
      {status !== "complete" && status !== "uncached" && (
        <div className={warning} role="status">
          {status === "partial"
            ? "Only one campus feed responded."
            : "The campus workflow couldn’t finish."}{" "}
          {ids.length && status === "unavailable"
            ? "Your previous results are still here."
            : "Practice opportunities are available."}
        </div>
      )}
      <div className="border-y border-[#cedcd4] py-4 text-sm leading-relaxed text-[#41564e]">
        <p className="font-semibold text-[#16382e]">
          {campus} campus · {results.length - campus} practice opportunities
        </p>
        <p>
          Xpectrum screens the class of 2027. Your browser checks those results
          against your year and adds fictional practice listings for all
          supported years. The order reflects your preferences.
        </p>
        {data.sample && (
          <p className="mt-2">
            Sample changes stay in this tab. Exit to return to your own profile.{" "}
            <a className="font-semibold text-[#006556] underline" href="/judge">
              Run the five-record evaluation
            </a>
          </p>
        )}
      </div>
      <ol>
        {results.slice(0, limit).map(({ job, reasons, missing }, index) => (
          <li key={job.id}>
            {index === 0 && matching > 0 && (
              <h2 className="mt-7 text-xl font-semibold">For your profile</h2>
            )}
            {index === matching && (
              <div className="mt-7">
                <h2 className="text-xl font-semibold">Closest alternatives</h2>
                <p className="mt-1 text-sm text-[#50625c]">
                  These fit your graduation year. Some preferences differ or
                  weren’t listed.
                </p>
              </div>
            )}
            <details className="mt-3 rounded-2xl border border-[#d7ded8] bg-white p-5 open:border-[#74a996]">
              <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-[#50625c]">
                      {job.host} · {job.source}
                    </p>
                    <h3 className="mt-1 text-lg font-semibold tracking-tight">
                      {job.title}
                    </h3>
                  </div>
                  <span className="text-xl text-[#006556]" aria-hidden="true">
                    ＋
                  </span>
                </div>
                <p className="mt-2 text-sm text-[#50625c]">
                  {[job.kind, job.mode, job.city].filter(Boolean).join(" · ")} ·
                  Closes{" "}
                  {new Date(job.deadline).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    timeZone: "Asia/Kolkata",
                  })}
                </p>
                {reasons.length > 0 && (
                  <p className="mt-3 text-sm font-medium wrap-anywhere text-[#006556]">
                    Matches {reasons.join(" · ")}
                  </p>
                )}
                {!!missing.length && (
                  <p className="mt-2 text-sm text-[#854b12]">
                    Different or unspecified · {missing.join(", ")}
                  </p>
                )}
              </summary>
              <div className="mt-4 border-t border-[#d7ded8] pt-4 text-sm leading-6">
                <p>Eligible graduation years · {job.years}</p>
                <p>Skills · {job.skills.join(", ")}</p>
                <p>
                  Source · {job.source} {job.id} · Fictional listing
                </p>
              </div>
            </details>
          </li>
        ))}
      </ol>
      {limit < results.length && (
        <button
          className={`${action} mt-4`}
          type="button"
          onClick={() => more(limit + 8)}
        >
          Show more opportunities ({results.length - limit} left)
        </button>
      )}
    </main>
  );
}
