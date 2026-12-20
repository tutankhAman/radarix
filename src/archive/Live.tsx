import { useEffect, useState } from "react";
import { Scan } from "../dashboard/Scan";
import type { Progress } from "../lib/live";
import type { Run } from "./api";
import { action, label } from "./styles";

const titles = {
  "Feed A": "Official feed",
  "Feed B": "Community feed",
  Normalize: "Listings normalized",
  Merge: "Duplicates checked",
  Deadline: "Deadlines checked",
  Eligibility: "Eligibility checked",
  Review: "Review queue prepared",
  Score: "Fit scores calculated",
  Rank: "Ranking complete",
};
export function Live({ progress }: { progress: Progress }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(timer);
  }, []);
  const { steps } = progress;
  const last = steps.at(-1);
  return (
    <div className="mx-auto max-w-[960px] py-1">
      {location.pathname === "/" && <Scan steps={steps} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <strong>{last ? titles[last.stage] : "Checking both sources…"}</strong>
        <span className="font-mono text-xs">
          Run {progress.runId.slice(0, 8)}
        </span>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {(["Feed A", "Feed B"] as const).map((name) => {
          const feed = steps.find((step) => step.stage === name);
          return (
            <div
              className="flex items-center justify-between gap-3 border-t border-[#bad7cf] pt-2 text-sm"
              key={name}
            >
              {titles[name]}
              <span
                key={feed?.status ?? "waiting"}
                className="font-semibold motion-safe:transition motion-safe:duration-140 motion-safe:starting:translate-y-1 motion-safe:starting:opacity-0"
              >
                {feed
                  ? feed.status === "exception"
                    ? "Unavailable"
                    : feed.count === undefined
                      ? "Received"
                      : `${feed.count} received`
                  : slow
                    ? "Still waiting for the source"
                    : "Pending"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
export function Comparison({
  before,
  after,
  open,
}: {
  before: Run;
  after: Run;
  open: () => void;
}) {
  const sources = (run: Run) =>
    JSON.stringify(
      run.records
        .map(
          ({
            key,
            title,
            organizer,
            deadline,
            sourceUrl,
            eligibility,
            evidence,
          }) =>
            JSON.stringify([
              key,
              title,
              organizer,
              deadline,
              sourceUrl,
              eligibility,
              evidence,
            ]),
        )
        .sort(),
    );
  const same =
    before.status === "complete" &&
    after.status === "complete" &&
    before.referenceTime === after.referenceTime &&
    typeof before.policyVersion === "string" &&
    before.policyVersion === after.policyVersion &&
    sources(before) === sources(after);
  return (
    <section className="my-5 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-[#e1f2ec] px-5 py-4">
      <div>
        <h2 className={label}>Class of 2027 → 2028</h2>
        {same ? (
          <ul className="mt-2 flex flex-wrap gap-x-7 gap-y-1">
            {after.records.map((item) => {
              const from = before.records.find((row) => row.key === item.key);
              if (!from || from.action === item.action) return null;
              const change =
                item.action === "shortlisted"
                  ? "Now eligible"
                  : from.action === "shortlisted"
                    ? "No longer eligible"
                    : "Decision changed";
              return (
                <li key={item.key}>
                  <strong>{item.organizer}</strong> · {change}
                </li>
              );
            })}
          </ul>
        ) : (
          <p>
            The sources, timing or policy could not be matched. Other changes
            may affect this comparison.
          </p>
        )}
      </div>
      <button type="button" className={action} onClick={open}>
        Open 2027 run
      </button>
    </section>
  );
}
