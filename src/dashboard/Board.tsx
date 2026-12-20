import {
  Aperture,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  ChartNoAxesCombined,
  Cloud,
  CodeXml,
  Command,
  Database,
  Feather,
  Hexagon,
  Layers,
  Search,
  SlidersHorizontal,
  Triangle,
} from "lucide-react";

import type { Match } from "./model";
import { closing, date } from "./model";

const icons = [
  Boxes,
  Aperture,
  Layers,
  Command,
  Feather,
  Cloud,
  CodeXml,
  Database,
  Triangle,
  ChartNoAxesCombined,
  Hexagon,
] as const;
const palette = [
  "bg-[#e7ebff] text-[#4940b1]",
  "bg-[#dcf7ee] text-[#086452]",
  "bg-[#fff0de] text-[#aa4917]",
  "bg-[#1d2530] text-white",
  "bg-[#f5e4ff] text-[#7c33bb]",
  "bg-[#e1f2ff] text-[#17649f]",
];
function SymbolTile({ name }: { name: string }) {
  const index = Array.from(name).reduce((a, c) => a + c.charCodeAt(0), 0);
  const Icon = icons[index % icons.length] ?? Layers;
  return (
    <span
      className={`grid size-11 shrink-0 place-items-center rounded-[14px] ${palette[index % palette.length]}`}
    >
      <Icon size={22} strokeWidth={2.1} aria-hidden="true" />
    </span>
  );
}
export type Filter =
  "All" | "Campus" | "Practice" | "Closing soon" | "Full overlap";
export function Board({
  rows,
  overlaps,
  query,
  setQuery,
  filter,
  setFilter,
  expanded,
  expand,
  open,
  added,
}: {
  rows: Match[];
  overlaps: Set<Match>;
  query: string;
  setQuery: (value: string) => void;
  filter: Filter;
  setFilter: (f: Filter) => void;
  expanded: boolean;
  expand: () => void;
  open: (m: Match) => void;
  added: Set<string>;
}) {
  const term = query.toLowerCase().trim();
  const items = rows.filter((entry) => {
    const { job } = entry;
    return (
      (filter === "All" ||
        filter === job.source ||
        (filter === "Closing soon" && closing(entry)) ||
        (filter === "Full overlap" && overlaps.has(entry))) &&
      [
        job.title,
        job.host,
        job.role,
        job.city,
        job.mode,
        job.kind,
        ...job.skills,
      ]
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  });
  const show = expanded || filter !== "All" || !!term;
  const title = show
    ? "Opportunities"
    : rows[0]?.missing.length
      ? "Closest alternatives"
      : "Recommended for you";
  return (
    <section
      id="opportunities"
      className="min-w-0 scroll-mt-5 rounded-[24px] border border-[#e5e9ec] bg-white p-5 sm:px-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[19px] font-semibold tracking-[-.04em]">{title}</h2>
        <button
          className="flex min-h-9 cursor-pointer items-center gap-1 text-[13px] font-semibold hover:underline"
          type="button"
          onClick={() => {
            if (show) {
              setQuery("");
              setFilter("All");
              if (expanded) expand();
            } else expand();
          }}
        >
          {show ? "Back to top picks" : `View all ${rows.length}`}
          <ArrowRight size={15} />
        </button>
      </div>
      {show && (
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <label className="flex min-h-11 min-w-36 flex-1 items-center gap-2 rounded-xl border border-slate-200 px-3">
            <Search size={17} />
            <input
              className="min-w-0 flex-1"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search roles, skills or companies"
              aria-label="Search opportunities"
              type="search"
            />
          </label>
          <label className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-3">
            <SlidersHorizontal size={16} />
            <select
              aria-label="Filter opportunities"
              value={filter}
              onChange={(e) => setFilter(e.target.value as Filter)}
            >
              {[
                "All",
                "Campus",
                "Practice",
                "Closing soon",
                "Full overlap",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      {!items.length && (
        <p className="py-8 text-sm">
          No opportunities match this search.{" "}
          <button
            className="cursor-pointer font-bold underline"
            type="button"
            onClick={() => {
              setQuery("");
              setFilter("All");
            }}
          >
            Clear filters
          </button>
        </p>
      )}
      <ol className="mt-2 divide-y divide-slate-100">
        {items.slice(0, show ? items.length : 5).map((entry) => {
          const { job } = entry;
          return (
            <li key={job.id}>
              <button
                type="button"
                onClick={() => open(entry)}
                className="group flex w-full cursor-pointer items-center gap-3 rounded-lg py-3 text-left hover:bg-[#f7f9fb] sm:gap-4"
              >
                <SymbolTile name={job.host} />
                <span className="min-w-0 flex-1">
                  <strong className="block text-[15px] leading-tight font-semibold tracking-[-.025em] text-balance">
                    {job.title}
                    {added.has(job.id) && (
                      <span className="ml-2 rounded-full bg-[#d3f5e2] px-2 py-0.5 text-[11px] text-[#005541]">
                        New
                      </span>
                    )}
                  </strong>
                  <span className="mt-1 block text-xs text-[#52606d]">
                    {job.host} · {job.source}
                    {job.city && ` · ${job.city}`}
                  </span>
                </span>
                <span className="hidden rounded-full bg-[#f2f4f7] px-3 py-1.5 text-xs font-medium xl:inline">
                  {job.kind}
                </span>
                <span
                  className={`shrink-0 text-xs font-medium ${closing(entry) ? "text-[#a6470b]" : "text-[#475666]"}`}
                >
                  {date(job.deadline)}
                </span>
                <ArrowUpRight
                  size={16}
                  className="hidden text-slate-500 group-hover:text-black sm:block"
                />
              </button>
            </li>
          );
        })}
      </ol>
      <p className="border-t border-slate-100 pt-3 text-xs leading-relaxed text-[#556371]">
        Fictional listings · 18 Dec 2026. The campus workflow screens the class
        of 2027. Your year narrows those results. Practice listings cover all
        seven years.
      </p>
    </section>
  );
}
