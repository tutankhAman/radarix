import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import type { Review } from "../types";
import { ticks, timeline } from "./model";

const date = (at: number) =>
  new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

const series = [
  ["reviewed", "Reviewed", "#2867e9"],
  ["eligible", "Eligible", "#008376"],
  ["pending", "In review", "#9867dc"],
] as const;
function path(values: number[], y: (v: number) => number) {
  const step = 600 / (values.length - 1);
  return values.reduce((d, v, i) => {
    if (!i) return `M0,${y(v)}`;
    const a = y(values[i - 1] ?? v),
      b = y(v);
    return `${d} C${(i - 0.55) * step},${a} ${(i - 0.45) * step},${b} ${i * step},${b}`;
  }, "");
}

export function Activity({
  items,
  onSelect,
  sample = false,
}: {
  items: { at: number; result: Review }[];
  onSelect: (start: number, end: number) => void;
  sample?: boolean;
}) {
  const haze = useId();
  const [range, set] = useState(7);
  const [point, hover] = useState<number | null>(null);
  const days = timeline(items, range),
    selected = point === null ? null : days[point];
  const guide = ticks(Math.max(...days.map((day) => day.reviewed)));
  const y = (v: number) => 140 - (130 * v) / guide[4];
  return (
    <section className="@container min-w-0 rounded-[24px] border border-[#e5e9ec] bg-white p-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[19px] font-semibold tracking-[-.04em]">
          Review activity
          {sample && (
            <span className="block text-xs font-medium tracking-normal text-[#52616d]">
              Sample history
            </span>
          )}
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
      </div>
      <div className="relative mt-4 mb-6 ml-7 mr-3 h-[158px]">
        {guide.map((v) => (
          <div
            key={v}
            className="absolute left-0 w-full border-t border-dashed border-[#dee4eb]"
            style={{ top: `${y(v) / 1.5}%` }}
          >
            <span className="absolute -top-2 right-full whitespace-nowrap pr-3 text-[11px] text-[#5c6774]">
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
            <linearGradient id={haze} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="#7caffd" stopOpacity=".22" />
              <stop offset="1" stopColor="#e0e9ff" stopOpacity=".03" />
            </linearGradient>
          </defs>
          <path
            fill={`url(#${haze})`}
            d={`${path(
              days.map((d) => d.reviewed),
              y,
            )} L600,140 L0,140Z`}
          />
          {series.map(([key, , color]) => (
            <path
              key={key}
              d={path(
                days.map((d) => d[key]),
                y,
              )}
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
              aria-label={`Filter by ${date(d.at)}, ${d.reviewed} reviewed, ${d.eligible} eligible, ${d.pending} in review`}
              className="absolute top-0 h-full p-0 bg-transparent border-0 font-normal -translate-x-1/2 cursor-pointer rounded-sm hover:bg-sky-100/15"
              style={{
                left: `${left}%`,
                width: `${Math.min(10, 98 / (range - 1))}%`,
              }}
              onMouseEnter={() => hover(i)}
              onMouseLeave={() => hover(null)}
              onFocus={() => hover(i)}
              onBlur={() => hover(null)}
              onClick={() => onSelect(d.at, d.end)}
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
              {(i === range - 1 ||
                (i % Math.ceil(range / 7) === 0 && i < range - 2) ||
                range === 7) && (
                <span className="absolute -bottom-4 left-1/2 -translate-x-1/2 text-[11px] whitespace-nowrap text-[#54606d]">
                  <span className="@min-[470px]:hidden">
                    {new Date(d.at).getDate()}
                  </span>
                  <span className="hidden @min-[470px]:inline">
                    {date(d.at)}
                  </span>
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
            <strong>{date(selected.at)}</strong>
            {series.map(([key, name]) => (
              <span className="flex justify-between" key={key}>
                {name}
                <b>{selected[key]}</b>
              </span>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
