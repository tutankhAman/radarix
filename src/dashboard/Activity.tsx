import { ChevronDown, TriangleAlert } from "lucide-react";
import { useState } from "react";
import type { Run } from "../archive/api";
import { date, type SampleDay, timeline } from "./model";

const series = [
  ["raw", "Discovered", "#2867e9"],
  ["unique", "Unique", "#008376"],
  ["matched", "Matched", "#9867dc"],
] as const;
const guide = [0, 15, 30, 45, 60];
const y = (v: number) => 140 - v * 2.17;
function path(values: number[]) {
  const step = 600 / (values.length - 1);
  return values.reduce((d, v, i) => {
    if (!i) return `M0,${y(v)}`;
    const a = y(values[i - 1] ?? v),
      b = y(v);
    return `${d} C${(i - 0.55) * step},${a} ${(i - 0.45) * step},${b} ${i * step},${b}`;
  }, "");
}

export function Activity({
  run,
  open,
}: {
  run: Run | undefined;
  open: (d: SampleDay) => void;
}) {
  const [range, set] = useState(7);
  const [point, hover] = useState<number | null>(null);
  const days = timeline(run).slice(-range),
    selected = point === null ? null : days[point];
  return (
    <section className="min-w-0 rounded-[24px] border border-[#e5e9ec] bg-white p-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[19px] font-semibold tracking-[-.04em]">
          Opportunity activity
          <span className="block text-xs font-medium tracking-normal text-[#52616d]">
            Class of 2027 · Simulated history
          </span>
        </h2>
        <div className="relative shrink-0">
          <select
            aria-label="Activity period"
            value={range}
            onChange={(e) => {
              hover(null);
              set(Number(e.target.value));
            }}
            className="min-h-9 cursor-pointer appearance-none rounded-full bg-[#f3f5f7] pr-8 pl-3 text-xs font-semibold"
          >
            {[7, 14, 30].map((n) => (
              <option key={n} value={n}>
                Last {n} days
              </option>
            ))}
          </select>
          <ChevronDown
            size={14}
            className="pointer-events-none absolute top-2.5 right-3"
          />
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-[#4c5866]">
        {series.map(([id, label, color]) => (
          <span key={id} className="flex items-center gap-1.5">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: color }}
            />
            {label}
          </span>
        ))}
        <label className="relative ml-auto flex min-h-9 items-center text-[#00584b]">
          <select
            className="min-h-9 cursor-pointer appearance-none rounded-lg bg-[#eef7f3] pl-3 pr-7 font-semibold forced-colors:appearance-auto"
            aria-label="Open daily digest"
            value=""
            onChange={(event) => {
              const day = days.find((d) => String(d.at) === event.target.value);
              if (day) open(day);
            }}
          >
            <option value="" disabled>
              Daily digest
            </option>
            {days
              .slice()
              .reverse()
              .map((d) => (
                <option key={d.at} value={d.at}>
                  {date(d.at)} · {d.matched} matched
                </option>
              ))}
          </select>
          <ChevronDown
            size={14}
            aria-hidden
            className="pointer-events-none absolute right-2"
          />
        </label>
      </div>
      <div className="relative mt-4 mb-6 ml-7 mr-3 h-[158px]">
        {guide.map((v) => (
          <div
            key={v}
            className="absolute left-0 w-full border-t border-dashed border-[#dee4eb]"
            style={{ top: `${y(v) / 1.5}%` }}
          >
            <span className="absolute -top-2 right-full pr-3 text-[11px] text-[#5c6774]">
              {v}
            </span>
          </div>
        ))}
        <svg
          viewBox="0 0 600 150"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="haze" x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="#7caffd" stopOpacity=".22" />
              <stop offset="1" stopColor="#e0e9ff" stopOpacity=".03" />
            </linearGradient>
          </defs>
          <path
            fill="url(#haze)"
            d={`${path(days.map((d) => d.raw))} L600,140 L0,140Z`}
          />
          {series.map(([key, , color]) => (
            <path
              key={key}
              d={path(days.map((d) => d[key]))}
              stroke={color}
              vectorEffect="non-scaling-stroke"
              strokeWidth="2.4"
              fill="none"
              strokeLinecap="round"
            />
          ))}
        </svg>
        {days.map((d, i) => {
          const left = (i * 100) / (range - 1);
          return (
            <button
              key={d.at}
              type="button"
              tabIndex={i === range - 1 ? 0 : -1}
              onKeyDown={(event) => {
                const target =
                  event.key === "ArrowLeft"
                    ? event.currentTarget.previousElementSibling
                    : event.key === "ArrowRight"
                      ? event.currentTarget.nextElementSibling
                      : null;
                if (target instanceof HTMLButtonElement) {
                  event.preventDefault();
                  target.focus();
                }
              }}
              aria-label={`Open ${date(d.at)} digest, ${d.raw} discovered, ${d.unique} unique, ${d.matched} matched${d.unavailable ? ", both feeds unavailable" : d.partial ? ", feed issue" : ""}`}
              className="absolute top-0 h-full -translate-x-1/2 cursor-pointer rounded-sm hover:bg-sky-100/15"
              style={{
                left: `${left}%`,
                width: `${Math.min(10, 98 / (range - 1))}%`,
              }}
              onMouseEnter={() => hover(i)}
              onMouseLeave={() => hover(null)}
              onFocus={() => hover(i)}
              onBlur={() => hover(null)}
              onClick={() => open(d)}
            >
              {(i === point || i === range - 1) &&
                series.map(([key, , color]) => (
                  <span
                    key={key}
                    style={{
                      top: `${y(d[key]) / 1.5}%`,
                      backgroundColor: color,
                    }}
                    className="absolute left-1/2 size-[10px] -translate-1/2 rounded-full border-2 border-white"
                  />
                ))}
              {(d.partial || d.unavailable) && (
                <TriangleAlert
                  aria-hidden="true"
                  size={14}
                  className="absolute bottom-4 left-1/2 -translate-x-1/2 text-amber-800"
                />
              )}
              {(i === range - 1 ||
                (i % Math.ceil(range / 7) === 0 && i < range - 2) ||
                range === 7) && (
                <span className="absolute -bottom-4 left-1/2 -translate-x-1/2 text-[11px] whitespace-nowrap text-[#54606d]">
                  <span className="sm:hidden">
                    {new Date(d.at).getUTCDate()}
                  </span>
                  <span className="hidden sm:inline">{date(d.at)}</span>
                </span>
              )}
            </button>
          );
        })}
        {selected && point !== null && (
          <div
            role="tooltip"
            className="pointer-events-none absolute top-2 z-10 grid w-36 gap-1 rounded-xl bg-[#172629] p-3 text-xs text-white shadow-lg"
            style={{
              left: `clamp(0px, calc(${(point * 100) / (range - 1)}% - 4.5rem), 100% - 9rem)`,
            }}
          >
            <strong>
              {date(selected.at)} ·{" "}
              {selected.simulated ? "Simulated" : "Campus"}
            </strong>
            {series.map(([key, name]) => (
              <span className="flex justify-between" key={key}>
                {name}
                <b>{selected[key]}</b>
              </span>
            ))}
            {selected.unavailable && <span>Both feeds unavailable</span>}
            {selected.partial && <span>Feed interruption</span>}
          </div>
        )}
      </div>
    </section>
  );
}
