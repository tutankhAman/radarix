import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  FileQuestion,
  GitCompareArrows,
  History,
  Radar,
  Sunset,
  UploadCloud,
  Waypoints,
} from "lucide-react";
import { useState } from "react";
import "./dashboard.css";
import { Activity } from "../activity/Activity";
import { CaseRows } from "../dashboard/CaseRows";
import {
  type CaseActions,
  describeCase,
  formatDate,
  metrics,
} from "../dashboard/cases";

export function Dashboard({
  items,
  sample,
  open,
  browse,
  create,
  switchMode,
}: CaseActions & { sample: boolean; switchMode: () => void }) {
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
              {formatDate(now.getTime())} {now.getFullYear()} <span>·</span>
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
            <CaseRows items={items.slice(0, 5)} open={open} />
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
                    <strong>{describeCase(item).title}</strong>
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
            <p>Drop documents, photos or JSON here.</p>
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
