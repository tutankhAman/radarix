import { Circle, CircleAlert, CircleCheck, Radar } from "lucide-react";
import type { Progress } from "../lib/live";

const milestones = [
  ["Merge", "Merge duplicates"],
  ["Deadline", "Check deadlines"],
  ["Eligibility", "Check eligibility"],
  ["Review", "Flag uncertainties"],
  ["Rank", "Rank matches"],
] as const;

export function Scan({ steps }: Pick<Progress, "steps">) {
  return (
    <div className="relative isolate mb-5 overflow-hidden rounded-2xl bg-white p-4 text-[#102226]">
      <img
        alt=""
        src="/radarix-mist.webp"
        className="absolute inset-0 -z-10 size-full object-cover opacity-65"
      />
      <div className="flex items-center justify-between gap-3 sm:justify-around">
        <Radar
          size={86}
          strokeWidth={1}
          aria-hidden
          className="shrink-0 text-teal-900 motion-safe:animate-[spin_5s_linear_infinite]"
        />
        <ul className="space-y-2 rounded-2xl bg-white/80 px-4 py-3 text-sm font-medium">
          {milestones.map(([stage, title]) => {
            const step = steps.find((s) => s.stage === stage);
            const failed = step?.status === "exception";
            const Icon = failed ? CircleAlert : step ? CircleCheck : Circle;
            return (
              <li key={stage} className="flex items-center gap-2">
                <Icon
                  aria-hidden
                  size={16}
                  className={
                    failed
                      ? "text-red-800"
                      : step
                        ? "text-teal-800"
                        : "text-slate-500"
                  }
                />
                {title}
                {failed ? (
                  <span className="text-red-800">Failed</span>
                ) : (
                  <span className="sr-only">
                    {step ? "Complete" : "Pending"}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
