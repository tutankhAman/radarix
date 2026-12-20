import "@fontsource-variable/dm-sans";
import {
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarClock,
  CalendarDays,
  ChevronRight,
  CircleCheck,
  FileQuestion,
  History,
  Layers3,
  LayoutDashboard,
  Moon,
  Radar,
  ScanLine,
  Sun,
  Sunset,
  UserRound,
  Waypoints,
} from "lucide-react";
import { useEffect, useState } from "react";
import { recentCampus } from "../archive/api";
import { Activity } from "../dashboard/Activity";
import { Board, type Filter } from "../dashboard/Board";
import {
  DaySummary,
  Decision,
  Drawer,
  JobDetails,
  RunHistory,
} from "../dashboard/Details";
import {
  changes,
  closing,
  date,
  fullOverlap,
  matchesSnapshot,
  reference,
} from "../dashboard/model";
import { useBoard, useDashboardPanel } from "../dashboard/navigation";
import { rank } from "./catalog";
import type { Saved } from "./profile";

const titles = {
  history: "Run history",
  screening: "Campus screening",
  review: "Review inbox",
  profile: "Your radar profile",
  detail: "Opportunity details",
  day: "Daily summary",
  digest: "Daily briefing",
};
const link =
  "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-2.5 font-semibold hover:bg-[#e7edef]";
const card =
  "min-w-0 rounded-[24px] border border-[#e5e9ec] bg-white p-5 sm:px-6";
const heading = "text-[19px] font-semibold tracking-[-.04em]";
function welcome() {
  const h = new Date().getHours();
  if (h < 5 || h >= 18) return ["evening", Moon] as const;
  if (h >= 12) return ["afternoon", Sunset] as const;
  return ["morning", Sun] as const;
}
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
  const { profile, ids, status } = data;
  const { panel, show } = useDashboardPanel();
  const [forget, ask] = useState(false);
  useEffect(() => {
    if (panel?.kind !== "profile") ask(false);
  }, [panel]);
  const { filter, setFilter, query, setQuery, expanded, setExpanded } =
    useBoard(data.sample);
  const [history] = useState(recentCampus);
  const index = history.findIndex((entry) => matchesSnapshot(data, entry.run));
  const run = history[index]?.run;
  const previous =
    index >= 0
      ? history
          .slice(index + 1)
          .find((entry) => entry.run.status === "complete")?.run
      : undefined;
  const delta =
    run?.status === "complete" && previous ? changes(run, previous) : null;
  const added = new Set((delta?.added ?? []).map((r) => r.sourceId ?? ""));
  const rows = rank(profile, ids);
  const campus = rows.filter((m) => m.job.source === "Campus");
  const overlaps = new Set(rows.filter((m) => fullOverlap(m, profile)));
  const soon = rows
    .filter(closing)
    .sort((a, b) => Date.parse(a.job.deadline) - Date.parse(b.job.deadline));
  const [period, Weather] = welcome();
  function browse(f: Filter) {
    setQuery("");
    setFilter(f);
    setExpanded(true);
    show(null);
    requestAnimationFrame(() =>
      document
        .getElementById("opportunities")
        ?.scrollIntoView({ block: "start" }),
    );
  }
  const screen = () => show({ kind: "screening" }),
    review = () => show({ kind: "review" }),
    log = () => show({ kind: "history" }),
    digest = () => show({ kind: "digest" });
  const stats = [
    run
      ? {
          name: "Discovered",
          value: run.inputCount,
          Icon: ScanLine,
          click: screen,
        }
      : {
          name: "Available",
          value: rows.length,
          Icon: Layers3,
          click: () => browse("All"),
        },
    run
      ? {
          name: "Campus matches",
          value: campus.length,
          Icon: CircleCheck,
          click: () => browse("Campus"),
        }
      : {
          name: "Full overlap",
          value: overlaps.size,
          Icon: CircleCheck,
          click: () => browse("Full overlap"),
        },
    run
      ? {
          name: "In review",
          value: run.reviewQueue.length,
          Icon: FileQuestion,
          click: review,
        }
      : {
          name: "Practice",
          value: rows.length - campus.length,
          Icon: BriefcaseBusiness,
          click: () => browse("Practice"),
        },
    {
      name: "Closing soon",
      value: soon.length,
      Icon: CalendarClock,
      click: () => browse("Closing soon"),
    },
  ];
  const menu = [
    {
      name: "Home",
      Icon: LayoutDashboard,
      click: () => {
        setFilter("All");
        setQuery("");
        setExpanded(false);
        window.scrollTo(0, 0);
      },
    },
    {
      name: "Jobs",
      Icon: BriefcaseBusiness,
      click: () => browse("All"),
    },
    { name: "Review inbox", Icon: FileQuestion, click: review },
    { name: "Run history", Icon: History, click: log },
    {
      name: "Profile",
      Icon: UserRound,
      click: () => {
        ask(false);
        show({ kind: "profile" });
      },
    },
  ];
  const close = () => {
    ask(false);
    show(null);
  };
  const profileAction = (action: () => void) => () => {
    if (panel) close();
    action();
  };
  const profileActions = (
    <>
      {" "}
      <div className="mt-3 flex flex-wrap text-[13px]">
        <button className={link} onClick={profileAction(edit)} type="button">
          Edit profile
        </button>
        {data.sample ? (
          <button className={link} onClick={profileAction(reset)} type="button">
            Exit sample
          </button>
        ) : (
          <>
            <button
              className={link}
              onClick={profileAction(trySample)}
              type="button"
            >
              Use sample profile
            </button>
            <button className={link} onClick={() => ask(!forget)} type="button">
              Reset profile
            </button>
          </>
        )}
      </div>
      {forget && (
        <div className="mt-2 rounded-xl bg-amber-50 p-3 text-sm">
          Delete saved preferences and clear this shortlist? Your account stays
          active.
          <button className={link} type="button" onClick={profileAction(reset)}>
            Forget profile
          </button>
          <button className={link} type="button" onClick={() => ask(false)}>
            Keep profile
          </button>
        </div>
      )}
    </>
  );
  const first = campus[0] ?? rows[0];
  const brief = (
    <>
      {" "}
      <p>
        {campus.length
          ? `The campus feed has ${campus.length} matches for your graduation year.`
          : "Explore the practice catalog for your graduation year."}{" "}
        {soon.length > 0
          ? `${soon.length} listings close in the next three days.`
          : "No deadlines in the next three days."}
      </p>
      {delta && (
        <p className="mt-2">
          {delta.added.length + delta.removed.length
            ? `${delta.added.length} added and ${delta.removed.length} removed from the campus shortlist.`
            : "No changes since your last complete campus run."}
        </p>
      )}
    </>
  );
  return (
    <main
      style={{ fontFamily: "'DM Sans Variable',sans-serif" }}
      className="mx-auto grid max-w-[1240px] items-start gap-3 px-4 pb-10 text-[#142329] selection:bg-[#d6e7ff] sm:px-10 lg:grid-cols-[60px_minmax(0,1fr)] lg:gap-4 [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-[#075b70]"
    >
      <nav
        aria-label="Dashboard"
        className="flex justify-around gap-1 rounded-[22px] border border-[#e6eaed] bg-white p-1.5 lg:sticky lg:top-4 lg:flex-col lg:items-center lg:gap-3 lg:rounded-[24px] lg:py-3"
      >
        {menu.map(({ name, Icon, click }, i) => (
          <button
            key={name}
            type="button"
            onClick={click}
            aria-label={name}
            title={name}
            className={`grid h-12 min-w-0 flex-1 cursor-pointer place-items-center content-center gap-1 rounded-2xl transition-colors lg:size-11 lg:flex-none lg:rounded-full ${(expanded ? i === 1 : i === 0) ? "bg-[#e2f59e] text-black" : "text-slate-600 hover:bg-slate-100"}`}
          >
            <Icon size={20} strokeWidth={1.8} />
            <span className="text-[11px] font-semibold tracking-tight lg:hidden">
              {["Home", "Jobs", "Review", "History", "Profile"][i]}
            </span>
          </button>
        ))}
      </nav>
      <div className="min-w-0 space-y-4">
        <section className="relative isolate overflow-hidden rounded-[26px] bg-[#def4f2] p-4 sm:p-6">
          <img
            src="/radarix-mist.webp"
            fetchPriority="high"
            alt=""
            width={2172}
            height={724}
            className="absolute inset-0 -z-10 size-full object-cover object-[44%_50%]"
          />
          <div className="absolute inset-0 -z-10 bg-linear-to-r from-white/55 to-transparent sm:from-white/25" />
          <div className="flex flex-wrap items-start justify-between gap-4 sm:px-1">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[13px] font-medium">
                <Weather size={17} strokeWidth={1.8} />
                18 Dec 2026 · 09:00 IST
                <span
                  aria-hidden="true"
                  className="size-1 rounded-full bg-current"
                />
                Simulation
              </div>
              <h1 className="mt-3 text-[clamp(29px,3.1vw,46px)] leading-[1.1] font-medium tracking-[-.058em] wrap-anywhere">
                Good {period}
                {profile.name ? `, ${profile.name}` : ""}.
              </h1>
              <p className="mt-2 text-sm font-medium text-[#203745]">
                Class of {profile.year} · {campus.length} campus ·{" "}
                {rows.length - campus.length} practice opportunities
              </p>
            </div>
            <button
              type="button"
              onClick={refresh}
              className="inline-flex min-h-12 shrink-0 cursor-pointer items-center gap-2.5 rounded-full bg-[#10191d] px-5 text-[15px] font-semibold text-white shadow-sm transition-colors hover:bg-[#104f47] sm:mt-2"
            >
              <Radar size={19} />
              {status === "unavailable" ? "Retry campus run" : "Run radar"}
              <ArrowUpRight size={17} />
            </button>
          </div>
          <div className="mt-7 grid grid-cols-2 gap-2.5 md:grid-cols-4 sm:gap-3">
            {stats.map(({ name, Icon, value, click }, i) => (
              <button
                key={name}
                type="button"
                onClick={click}
                className={`group cursor-pointer rounded-[19px] border border-white/65 p-3 text-left backdrop-blur-lg transition-colors hover:bg-white sm:px-4 sm:py-3.5 ${["bg-white/75", "bg-[#eafff4]/80", "bg-[#f2efff]/80", "bg-[#fff8dd]/85"][i]}`}
              >
                <span className="flex items-center gap-1.5 text-[12px] font-medium tracking-[-.02em] sm:text-[14px]">
                  <Icon size={16} strokeWidth={1.8} />
                  {name}
                </span>
                <span className="mt-1 block text-xs text-[#47545b]">
                  {run
                    ? [
                        "Campus feeds",
                        `Class of ${profile.year}`,
                        "Class of 2027",
                        "All listings",
                      ][i]
                    : [
                        "Your shortlist",
                        "All preferences",
                        "Your class",
                        "All listings",
                      ][i]}
                </span>
                <span className="mt-3 flex items-center justify-between">
                  <span className="text-[31px] leading-none font-semibold tracking-[-.06em] tabular-nums">
                    {value}
                  </span>
                  <span className="grid size-7 place-items-center rounded-full bg-white text-black group-hover:bg-slate-100">
                    <ArrowUpRight size={15} />
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
        {run && status === "complete" && !campus.length && (
          <div className="flex flex-wrap items-center gap-x-3 rounded-2xl bg-[#edf4ff] px-4 py-2 text-sm">
            <p className="mr-auto">
              The 2027 campus shortlist has no matches for your class.
            </p>
            <button
              className={link}
              type="button"
              onClick={() => browse("Practice")}
            >
              Browse practice roles <ArrowRight size={16} />
            </button>
            <a className={link} href="/discover">
              Find live roles <ArrowUpRight size={16} />
            </a>
          </div>
        )}
        {status !== "complete" && (
          <p
            role="status"
            className="rounded-2xl bg-[#fff3d9] p-4 text-sm text-[#703816]"
          >
            {status === "partial"
              ? "One campus feed responded."
              : status === "uncached"
                ? "Run radar to add the campus results on this device."
                : "The campus workflow couldn’t finish."}{" "}
            {status === "unavailable" && ids.length
              ? "Your last shortlist is still here."
              : "Practice listings are available."}
          </p>
        )}
        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.95fr)_minmax(0,1fr)]">
          <div className="grid min-w-0 gap-4">
            <Activity run={run} open={(day) => show({ kind: "day", day })} />
            <Board
              query={query}
              setQuery={setQuery}
              rows={rows}
              overlaps={overlaps}
              expanded={expanded}
              filter={filter}
              setFilter={setFilter}
              expand={() => setExpanded(!expanded)}
              open={(entry) => show({ kind: "detail", entry })}
              added={added}
            />
          </div>
          <aside className="grid min-w-0 gap-4">
            <section className={card}>
              <div className="mb-2 flex min-h-9 items-center justify-between gap-2">
                <h2 className={heading}>Upcoming deadlines</h2>
                <button
                  type="button"
                  onClick={() => browse("Closing soon")}
                  aria-label="See closing opportunities"
                  className="grid size-9 cursor-pointer place-items-center rounded-full bg-[#f3f5f7] hover:bg-slate-200"
                >
                  <ArrowUpRight size={18} />
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {soon.slice(0, 3).map((entry, i) => {
                  const { job } = entry;
                  return (
                    <button
                      type="button"
                      key={job.id}
                      onClick={() =>
                        show({
                          kind: "detail",
                          entry,
                        })
                      }
                      className="flex min-h-[69px] w-full cursor-pointer items-center gap-3 py-2.5 text-left hover:bg-slate-50"
                    >
                      <span
                        className={`flex size-[45px] shrink-0 flex-col items-center justify-center rounded-xl leading-tight ${["bg-[#fce9df]", "bg-[#e5f5ee]", "bg-[#ecebff]"][i]}`}
                      >
                        <span className="text-[17px] font-semibold">
                          {date(job.deadline).split(" ")[0]}
                        </span>
                        <span className="text-[10px] font-semibold uppercase">
                          {date(job.deadline).split(" ")[1]}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-[14px] leading-[1.2] font-semibold tracking-[-.025em]">
                          {job.title}
                        </span>
                        <span className="mt-1 block text-xs text-[#53616d]">
                          {job.host}
                        </span>
                      </span>
                      <ChevronRight
                        size={16}
                        className="shrink-0 text-slate-500"
                      />
                    </button>
                  );
                })}
                {!soon.length && (
                  <p className="py-6 text-sm">
                    No deadlines within three days.
                  </p>
                )}
              </div>
            </section>
            <section className="relative isolate overflow-hidden rounded-[24px] bg-[#132529] p-6 text-white">
              <Waypoints
                className="absolute -top-6 -right-5 -z-10 text-[#d3f7d5]/10"
                size={160}
                strokeWidth={1}
              />
              <p className="mb-4 flex items-center gap-2 text-[12px] font-medium text-[#cdedaa]">
                <span className="size-2 rounded-full bg-[#def794]" />
                Daily briefing
              </p>
              <h2 className="text-[23px] leading-tight font-medium tracking-[-.04em]">
                {first
                  ? `Start with ${first.job.host}.`
                  : "Your morning update"}
              </h2>
              <div className="mt-3 text-sm leading-relaxed text-[#d6e4e5]">
                {brief}
              </div>
              <button
                onClick={digest}
                type="button"
                className="mt-5 inline-flex min-h-10 cursor-pointer items-center gap-3 rounded-full bg-[#e2f59e] px-4 text-sm font-semibold text-[#182717] hover:bg-white"
              >
                Read briefing <ArrowRight size={16} />
              </button>
            </section>
            <section className={card}>
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-full bg-[#dee8fd] font-semibold">
                  {profile.name.trim().slice(0, 1).toUpperCase() || (
                    <UserRound size={19} />
                  )}
                </span>
                <div>
                  <h2 className="text-[15px] font-semibold">
                    {data.sample ? "Sample profile" : "Your profile"}
                  </h2>
                  <p className="text-xs text-slate-600">
                    Class of {profile.year} · {profile.skills.length} skills
                  </p>
                </div>
              </div>
              {panel?.kind !== "profile" && profileActions}
            </section>
          </aside>
        </div>
      </div>
      {panel && (
        <Drawer
          title={
            panel.kind === "day"
              ? `Digest · ${date(panel.day.at)}`
              : titles[panel.kind]
          }
          close={close}
        >
          {panel.kind === "detail" && (
            <JobDetails entry={panel.entry} run={run} />
          )}
          {panel.kind === "day" && <DaySummary day={panel.day} />}
          {panel.kind === "history" && <RunHistory log={history} />}
          {panel.kind === "review" && (
            <>
              <p>
                {run
                  ? `${run.reviewQueue.length} listings need clarification for the 2027 campus evaluation.`
                  : "Run the campus radar to see the review inbox."}
              </p>
              {run?.reviewQueue.map((item) => (
                <Decision item={item} key={item.key} />
              ))}
              <a className={link} href="/judge">
                Try a reviewer correction in the five-record case{" "}
                <ArrowUpRight size={16} />
              </a>
            </>
          )}
          {panel.kind === "screening" && run && (
            <>
              <p>
                {run.inputCount} listings · {run.distinctCount} unique ·{" "}
                {run.shortlist.length} shortlisted for the class of 2027.
              </p>
              <p className="text-slate-600">
                The original workflow decisions remain separate from your
                personalized order.
              </p>
              {run.records.map((item) => (
                <Decision item={item} key={item.key} />
              ))}
            </>
          )}
          {panel.kind === "digest" && (
            <>
              <p className="flex items-center gap-2">
                <CalendarDays size={16} />
                {date(reference)} · Simulated campus day
              </p>
              {brief}
              {first && (
                <button
                  className={link}
                  onClick={() => show({ kind: "detail", entry: first })}
                  type="button"
                >
                  {first.job.title} <ArrowRight size={16} />
                </button>
              )}
              {run && (
                <>
                  <h3 className="font-bold">Xpectrum digest · Class of 2027</h3>
                  <p className="whitespace-pre-wrap">{run.digest}</p>
                  <button className={link} onClick={review} type="button">
                    {run.reviewQueue.length} in review <ArrowRight size={16} />
                  </button>
                </>
              )}
            </>
          )}
          {panel.kind === "profile" && (
            <>
              <h3 className="text-lg font-semibold">
                {profile.name || "Student"} · Class of {profile.year}
              </h3>
              <p>
                {[
                  profile.city,
                  profile.field,
                  ...profile.roles,
                  ...profile.kinds,
                  ...profile.modes,
                  ...profile.skills,
                ]
                  .filter(Boolean)
                  .join(" · ") || "Open to all roles"}
              </p>
              {profileActions}
            </>
          )}
        </Drawer>
      )}
    </main>
  );
}
