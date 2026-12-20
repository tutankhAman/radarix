import { ArrowRight, Search, UploadCloud } from "lucide-react";
import { useState } from "react";
import type { Entry } from "../app/workspace";
import type { Decision } from "../types";
import { CaseRows } from "./CaseRows";
import {
  type CaseActions,
  describeCase,
  type Filter,
  formatDate,
  labels,
  metrics,
} from "./cases";

export function CaseList({
  items,
  filter,
  open,
  browse,
  remove,
  create,
  batchKeys,
  onShowAll,
}: CaseActions & {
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
      const text = [
        i.packet.case_id,
        i.packet.question,
        describeCase(i).subtitle,
      ]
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
          {filter.day && `on ${formatDate(filter.day[0])}`}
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
      <CaseRows items={visible} open={open} history remove={remove} />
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
