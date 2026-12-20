import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  CircleMinus,
  FileCheck2,
  FileQuestion,
  FileText,
  GitCompareArrows,
  History,
  Network,
  Radar,
  ScanLine,
  Search,
  ShieldCheck,
  Sunset,
  Trash2,
  UploadCloud,
  Waypoints,
} from "lucide-react";
import { useState } from "react";
import "./dashboard.css";
import { Activity } from "../activity/Activity";
import type { Decision } from "../types";
import { type Entry, labels, titles } from "./workspace";
export type Filter = {
  decision?: Decision;
  day?: [number, number];
  history?: boolean;
};
type Props = {
  items: Entry[];
  sample: boolean;
  open: (item: Entry) => void;
  browse: (filter: Filter) => void;
  create: (files?: File[]) => void;
  switchMode: () => void;
};
const metrics = [
  { label: "Cases reviewed", icon: ScanLine, filter: {} },
  { label: "Eligible", icon: CheckCircle2, filter: { decision: "eligible" } },
  {
    label: "In review",
    icon: FileQuestion,
    filter: { decision: "insufficient_info" },
  },
  {
    label: "Ineligible",
    icon: CircleMinus,
    filter: { decision: "ineligible" },
  },
] as const;
const themes = [FileCheck2, GitCompareArrows, Network, ShieldCheck, FileText];
const date = (at: number) =>
  new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
export function describe(item: Entry) {
  const { question, case_id } = item.packet;
  const match = question.match(/^Does (.+) qualify for the (.+) drive\?$/);
  return {
    title: match ? `${match[1]} · ${match[2]}` : question,
    subtitle: item.sample && titles[case_id] ? titles[case_id] : case_id,
  };
}
function Rows({
  items,
  open,
  remove,
  history,
}: {
  items: Entry[];
  open: Props["open"];
  remove?: (entry: Entry) => void;
  history?: boolean;
}) {
  return (
    <div className="queue-rows">
      {items.map((item, i) => {
        const { title, subtitle } = describe(item);
        const Badge = themes[i % themes.length] ?? FileText;
        return (
          <div key={item.key} className="queue-line">
            <button
              type="button"
              onClick={() => open(item)}
              className="queue-row"
            >
              <span className={`case-icon tint-${i % 5}`}>
                <Badge size={21} />
              </span>
              <span className="case-name">
                <strong>{title}</strong>
                <small>
                  {subtitle} · {item.packet.documents.length} records
                  {history && ` · ${date(item.at)}`}
                </small>
              </span>
              <span className={`outcome tone-${item.result.decision}`}>
                {labels[item.result.decision]}
              </span>
              <span className="proof-count">
                {item.result.evidence.length} cited
              </span>
              <ArrowUpRight className="queue-arrow" size={15} />
            </button>
            {remove && !item.sample && (
              <button
                type="button"
                className="round-btn"
                aria-label={`Delete ${item.packet.case_id}`}
                onClick={() => remove(item)}
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
export function CaseList({
  items,
  filter,
  open,
  browse,
  remove,
  create,
  batchKeys,
  onShowAll,
}: Pick<Props, "items" | "open" | "browse" | "create"> & {
  filter: Filter;
  batchKeys?: string[] | undefined;
  onShowAll?: (() => void) | undefined;
  remove: (item: Entry) => void;
}) {
  const [query, setQuery] = useState("");
  const [show, setShow] = useState(20);
  const batch = batchKeys ? new Set(batchKeys) : null;
  const scope = batch ? items.filter((i) => batch.has(i.key)) : items;
  const [sort, setSort] = useState(batch ? "review" : "newest");
  const terms = query.trim().toLowerCase().split(/\s+/);
  const shown = scope
    .filter((i) => {
      if (filter.day && (i.at < filter.day[0] || i.at >= filter.day[1]))
        return false;
      if (filter.decision && i.result.decision !== filter.decision)
        return false;
      const text = [i.packet.case_id, i.packet.question, describe(i).subtitle]
        .join(" ")
        .toLowerCase();
      return terms.every((term) => text.includes(term));
    })
    .sort((a, b) => {
      if (sort === "review") {
        const priority =
          Number(b.result.decision === "insufficient_info") -
          Number(a.result.decision === "insufficient_info");
        if (priority) return priority;
      }
      return sort === "id"
        ? a.packet.case_id.localeCompare(b.packet.case_id, "en", {
            numeric: true,
          })
        : b.at - a.at;
    });
  function chooseDecision(decision?: Decision) {
    setShow(20);
    const { decision: _, ...rest } = filter;
    browse(decision ? { ...rest, decision } : rest);
  }
  const title = batch
    ? "Batch results"
    : filter.history
      ? "Review history"
      : "Cases";
  const active = Boolean(query || filter.day || filter.decision);
  const visible = shown.slice(0, show);
  return (
    <section className="surface board">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1>{title}</h1>
        {batch && onShowAll && (
          <button
            type="button"
            className="text-btn batch-all"
            onClick={onShowAll}
          >
            View all saved cases <ArrowRight size={15} />
          </button>
        )}
        <button className="ink-btn" type="button" onClick={() => create()}>
          <UploadCloud size={17} /> New review
        </button>
      </div>
      {batch && (
        <>
          <p className="batch-help">
            Only cases from this upload appear here. Open a case to inspect its
            evidence.
          </p>
          <div className="metrics batch-summary">
            {metrics.map(({ label, icon: Icon, filter: option }) => {
              const decision =
                "decision" in option ? option.decision : undefined;
              return (
                <button
                  key={label}
                  className="metric"
                  type="button"
                  aria-pressed={decision === filter.decision}
                  onClick={() => chooseDecision(decision)}
                >
                  <span className="metric-label">
                    <Icon size={16} />
                    {decision ? label : "All cases"}
                  </span>
                  <span className="metric-value">
                    {decision
                      ? scope.filter((i) => i.result.decision === decision)
                          .length
                      : scope.length}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
      <div className="filters">
        <label>
          <Search size={17} />
          <input
            type="search"
            placeholder="Search by student, drive or ID"
            aria-label="Search cases"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShow(20);
            }}
          />
        </label>
        {!batch && (
          <select
            aria-label="Filter decisions"
            value={filter.decision ?? ""}
            onChange={(e) =>
              chooseDecision(
                (e.target.value || undefined) as Decision | undefined,
              )
            }
          >
            <option value="">All decisions</option>
            {Object.entries(labels).map(([key, value]) => (
              <option value={key} key={key}>
                {value}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Sort cases"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setShow(20);
          }}
        >
          <option value="review">In review first</option>
          <option value="newest">Newest first</option>
          <option value="id">Case ID</option>
        </select>
      </div>
      <div className="flex justify-between items-center mb-3 text-sm text-slate-600 flex-wrap gap-2">
        <span role="status">
          {visible.length < shown.length && `${visible.length} of `}
          {shown.length} {shown.length === 1 ? "case" : "cases"}{" "}
          {filter.day && `on ${date(filter.day[0])}`}
        </span>
        {active && (
          <button
            type="button"
            className="text-btn"
            onClick={() => {
              setQuery("");
              setShow(20);
              browse(filter.history ? { history: true } : {});
            }}
          >
            Clear filters
          </button>
        )}
      </div>
      <Rows items={visible} open={open} history remove={remove} />
      {!shown.length && (
        <div className="batch-empty">
          <strong>
            {active
              ? "No matching cases"
              : batch
                ? "No cases left in this batch"
                : "No reviews yet"}
          </strong>
          <p>
            {active
              ? "Try a different student, drive or ID, or clear the filters."
              : batch
                ? "View all saved cases or start a new review."
                : "Start a new review to check a placement packet."}
          </p>
        </div>
      )}
      {shown.length > show && (
        <button
          type="button"
          className="lime-btn mx-auto mt-4"
          onClick={() => setShow((n) => n + 20)}
        >
          Show more cases
        </button>
      )}
    </section>
  );
}
export function Dashboard({
  items,
  sample,
  open,
  browse,
  create,
  switchMode,
}: Props) {
  const now = new Date();
  const pending = items.filter(
    (row) => row.result.decision === "insufficient_info",
  );
  const greeting =
    now.getHours() < 12
      ? "morning"
      : now.getHours() < 17
        ? "afternoon"
        : "evening";
  const first = items[0];
  const [over, setOver] = useState(false);
  return (
    <div className="dash-stack">
      <section className="mist-banner">
        <div className="banner-row">
          <div>
            <p className="banner-date">
              <Sunset size={17} />
              {date(now.getTime())} {now.getFullYear()} <span>·</span>
              {sample ? "Sample workspace" : "My workspace"}
            </p>
            <h1>{sample ? `Good ${greeting}, Mira.` : "Placement reviews"}</h1>
            <div className="banner-caption dashboard-start">
              {sample && first ? (
                <>
                  <button
                    type="button"
                    className="text-btn"
                    onClick={() => open(first)}
                  >
                    Open sample case <ArrowRight size={15} />
                  </button>
                  <span>or start a new review with your own records.</span>
                </>
              ) : first ? (
                <span>
                  {pending.length
                    ? `${pending.length} ${pending.length === 1 ? "case needs" : "cases need"} more information.`
                    : "All reviews have a decision."}{" "}
                  Open a case to see the evidence.
                </span>
              ) : (
                <span>Upload a case or enter records manually.</span>
              )}
            </div>
          </div>
          <button type="button" className="ink-btn" onClick={() => create()}>
            <Radar size={19} /> New review <ArrowUpRight size={16} />
          </button>
        </div>
        <div className="metrics">
          {metrics.map(({ label, icon: Icon, filter }) => (
            <button
              key={label}
              className="metric"
              type="button"
              onClick={() => browse(filter)}
            >
              <span className="metric-label">
                <Icon size={16} />
                {label}
              </span>
              <strong className="metric-value">
                {"decision" in filter
                  ? items.filter((i) => i.result.decision === filter.decision)
                      .length
                  : items.length}
                <ArrowUpRight size={15} />
              </strong>
            </button>
          ))}
        </div>
      </section>
      <div className="dash-grid">
        <div className="dash-stack">
          <Activity
            items={items}
            sample={sample}
            onSelect={(start, end) => browse({ day: [start, end] })}
          />
          <section className="surface recent">
            <div className="card-title">
              <h2>Recent reviews</h2>
              <button
                type="button"
                className="text-btn"
                onClick={() => browse({})}
              >
                View all {items.length}
                <ArrowRight size={15} />
              </button>
            </div>
            <Rows items={items.slice(0, 5)} open={open} />
            {!first && (
              <button
                type="button"
                className="empty-upload"
                onClick={() => create()}
              >
                <UploadCloud /> Upload your first packet
              </button>
            )}
            <p className="fine-print">
              {sample
                ? "Fictional review history. Open a case to inspect the evidence or simulate a change."
                : "Reviews are saved in this browser. Open any case to inspect or replay it."}
            </p>
          </section>
        </div>
        <div className="dash-stack">
          <section className="surface attention">
            <div className="card-title">
              <h2>Needs attention</h2>
              <button
                type="button"
                className="round-btn"
                aria-label="View unresolved cases"
                onClick={() => browse({ decision: "insufficient_info" })}
              >
                <ArrowUpRight size={18} />
              </button>
            </div>
            {pending.slice(0, 3).map((item, i) => {
              const check = item.result.checks.find((c) => c.status !== "pass");
              return (
                <button
                  type="button"
                  key={item.key}
                  className="attention-row"
                  onClick={() => open(item)}
                >
                  <span className={`case-icon tint-${i + 5}`}>
                    {check?.status === "conflict" ? (
                      <GitCompareArrows size={20} />
                    ) : (
                      <FileQuestion size={20} />
                    )}
                  </span>
                  <span className="case-name">
                    <strong>{describe(item).title}</strong>
                    <small>
                      {check?.status === "conflict" ? "Conflicting" : "Missing"}{" "}
                      {check?.label === "CGPA"
                        ? "CGPA"
                        : check?.label.toLowerCase()}
                    </small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              );
            })}
            {!pending.length && (
              <p className="py-7 text-sm text-slate-600">
                No unresolved cases.
              </p>
            )}
          </section>
          {/* biome-ignore lint/a11y/noStaticElementInteractions: Dropping files is an alternative to the keyboard-accessible Upload files button. */}
          <section
            className={`drop-card ${over ? "drop-active" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              create(Array.from(e.dataTransfer.files));
            }}
          >
            <Waypoints
              aria-hidden
              size={159}
              strokeWidth={1}
              className="decoration"
            />
            <p className="mini-label">New review</p>
            <h2>{over ? "Drop files here" : "Review a packet"}</h2>
            <p>
              Drop PDF, DOCX, JSON, TXT or Markdown files here, or enter records
              yourself.
            </p>
            <button className="lime-btn" type="button" onClick={() => create()}>
              <UploadCloud size={17} /> Upload files <ArrowRight size={16} />
            </button>
          </section>
          <section className="surface profile-box">
            <div className="flex items-center gap-3">
              <span className="avatar">
                {sample ? "M" : <History size={18} />}
              </span>
              <div>
                <h2>{sample ? "Sample workspace" : "My workspace"}</h2>
                <p className="fine-print">
                  {sample ? "Fictional campus records" : "Saved on this device"}
                </p>
              </div>
            </div>
            <button className="text-btn" type="button" onClick={switchMode}>
              {sample ? "Go to my workspace" : "View samples"}
              <ArrowRight size={16} />
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
