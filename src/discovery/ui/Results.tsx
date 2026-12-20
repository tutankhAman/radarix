import { Search, Sparkles } from "lucide-react";
import { useState } from "react";
import { action as button } from "../../archive/styles";
import type { Profile } from "../../onboarding/profile";
import {
  type Action,
  type Coverage,
  type Discovery,
  type Lead,
  type Source,
  sources,
} from "../contracts";
import { expires } from "./client";
import { closingLabel, Evidence } from "./Evidence";
import { orderLeads } from "./preferences";

const providers = {
  jobicy: { name: "Jobicy", url: "https://jobicy.com/" },
  himalayas: { name: "Himalayas", url: "https://himalayas.app/" },
  greenhouse: { name: "Greenhouse", url: "https://www.greenhouse.com/" },
  ashby: { name: "Ashby", url: "https://www.ashbyhq.com/" },
  lever: { name: "Lever", url: "https://www.lever.co/" },
};
const statusText: Record<Coverage["status"], string> = {
  ok: "Available",
  empty: "No listings",
  failed: "Unavailable",
  throttled: "Rate limited",
  rejected: "Rejected",
  stale: "Out of date",
};
const labels: Record<Action, string> = {
  confirmed: "Confirmed matches",
  likely: "Likely matches",
  review: "Needs verification",
  duplicate: "Duplicates",
  expired: "Expired",
  excluded: "Excluded",
};
const dispositions = [
  "confirmed",
  "likely",
  "review",
  "expired",
  "excluded",
  "duplicate",
] as const;
const formatter = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});
export function local(value: string) {
  return `${formatter.format(new Date(value))} IST`;
}
function Provider({ source }: { source: Source }) {
  const { url, name } = providers[source];
  return (
    <a
      className="inline-flex min-h-11 items-center font-semibold text-[#006556] underline decoration-[#8dafaa] underline-offset-4 hover:decoration-current"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {name}
      <span aria-hidden="true"> ↗</span>
    </a>
  );
}
export function Attribution() {
  return (
    <div className="flex flex-wrap items-center gap-x-2 text-sm text-[#50625c]">
      Listings provided by{" "}
      {sources.map((source) => (
        <Provider key={source} source={source} />
      ))}
    </div>
  );
}

function CoveragePanel({ result }: { result: Discovery }) {
  return (
    <aside
      id="coverage"
      aria-label="Search coverage"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: the five-provider panel scrolls independently and needs keyboard access
      tabIndex={0}
      className="min-w-0 rounded-[24px] border border-[#e1e8e6] bg-white p-5 text-sm sm:p-6 lg:sticky lg:top-5 lg:max-h-[calc(100dvh-40px)] lg:overflow-auto"
    >
      <h2 className="mb-3 text-lg font-semibold tracking-tight">
        Search coverage
      </h2>
      <dl>
        <div className="mb-2 flex items-baseline justify-between border-b border-[#d7ded8] pb-2 font-semibold">
          <dt>Listings checked</dt>
          <dd className="text-2xl">{result.leads.length}</dd>
        </div>
        {dispositions.map((action) => (
          <div key={action} className="flex justify-between py-1">
            <dt>{labels[action]}</dt>
            <dd>
              {result.leads.filter((item) => item.action === action).length}
            </dd>
          </div>
        ))}
      </dl>
      <h3 className="mt-4 border-t border-[#d7ded8] pt-4 font-semibold">
        Data providers
      </h3>
      {sources.map((source) => {
        const c = result.coverage.find((row) => row.source === source);
        if (!c) return null;
        const prior = source === "himalayas" ? result.previous : undefined;
        const ok = c.status === "ok" || c.status === "empty";
        return (
          <div
            key={source}
            className="border-b border-[#d7ded8] pb-3 text-[#50625c]"
          >
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <strong className="py-3 text-[#172724]">
                {providers[source].name}
              </strong>
              <span
                className={
                  ok
                    ? "text-[#006556]"
                    : prior
                      ? "font-semibold text-[#804600]"
                      : "font-semibold text-[#a1282c]"
                }
              >
                {prior
                  ? "Refresh limited"
                  : c.refreshFailure
                    ? "Cached listings"
                    : statusText[c.status]}
              </span>
            </div>
            {prior ? (
              <p>Last retrieved {local(prior.checkedAt)}</p>
            ) : (
              <p>Checked {local(c.checkedAt)}</p>
            )}
            {!!c.missingBoards && (
              <p>
                {c.missingBoards} employer boards unavailable or awaiting
                refresh.
              </p>
            )}
            {c.pagesRead !== undefined && (
              <p>
                {c.pagesRead} {c.pagesRead === 1 ? "page" : "pages"} checked
              </p>
            )}
            {Boolean(c.omitted) && (
              <p>{c.omitted} outside the 80-listing limit</p>
            )}
            {c.refreshFailure && (
              <p>
                Refresh {c.refreshFailure}. Showing earlier listings without
                description evidence.
              </p>
            )}
            {c.pageFailure && (
              <p>Later page {c.pageFailure}. Earlier results are shown.</p>
            )}
            {c.internshipFailure && (
              <p>
                Internship search {c.internshipFailure}. Other results are
                shown.
              </p>
            )}
            {Boolean(c.expiring) && (
              <p>
                {c.expiring} omitted because the listing expires in under a
                minute
              </p>
            )}
            {c.truncated && !c.internshipFailure && !c.pageFailure && (
              <p>More listings may exist beyond the pages checked.</p>
            )}
            {c.rejected > 0 && <p>{c.rejected} rejected before screening</p>}
            {c.expired !== undefined && c.expired > 0 && (
              <p>{c.expired} expired before screening</p>
            )}
            {c.overlaps !== undefined && c.overlaps > 0 && (
              <p>
                {c.overlaps} overlapping search{" "}
                {c.overlaps === 1 ? "hit" : "hits"} removed
              </p>
            )}
            {c.retryAfter !== null &&
              (c.retryAfter >= 600 ? (
                <p>
                  Next refresh possible after{" "}
                  {local(
                    new Date(
                      Math.min(
                        Date.parse(c.checkedAt) + c.retryAfter * 1000,
                        8640000000000000,
                      ),
                    ).toISOString(),
                  )}
                  .
                </p>
              ) : (
                <p>Retry after {c.retryAfter} seconds.</p>
              ))}
          </div>
        );
      })}
      <p className="mt-4 text-xs text-[#50625c]">
        Policy · {result.policyVersion}
      </p>
    </aside>
  );
}

function LeadRow({
  item,
  interests,
  revealFit,
}: {
  item: Lead;
  interests: string[];
  revealFit?: ((id: string) => void) | undefined;
}) {
  if (item.action === "expired")
    return (
      <li className="border-t border-[#d7ded8] py-4">
        <strong>
          {providers[item.source].name} · {item.id}
        </strong>
        {item.details && (
          <p className="mt-1 text-sm text-[#50625c]">
            {closingLabel(item, local)}
          </p>
        )}
        {item.reasons.map((reason) => (
          <p key={reason}>
            {reason.replace(
              "of 3 preferred skills",
              "of 3 reference skills (TypeScript, SQL, Python)",
            )}
          </p>
        ))}
        <Evidence item={item} />
      </li>
    );
  return (
    <li className="mt-3 rounded-[22px] border border-[#e1e8e6] bg-white p-5 sm:p-6">
      <p className="mb-2 text-xs font-semibold text-[#536260]">
        {labels[item.action]}
      </p>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h3 className="text-xl leading-snug font-semibold tracking-tight">
          {item.title}
        </h3>
        {item.action === "confirmed" && item.score !== null && (
          <strong className="text-[#006556]">
            Screening score {item.score}
          </strong>
        )}
      </div>
      {interests.length > 0 && (
        <p className="mt-2 text-sm font-semibold wrap-anywhere text-[#006556]">
          Matches your preferences · {interests.join(" · ")}
        </p>
      )}
      <p className="mt-1">
        {item.company} · {item.location || "Location unknown"}
      </p>
      <p className="mt-2 text-sm text-[#50625c]">
        {providers[item.source].name} ·{" "}
        {item.source === "himalayas" || item.source === "greenhouse"
          ? "Updated"
          : item.source === "lever"
            ? "Created"
            : "Published"}{" "}
        {local(item.publishedAt)}
      </p>
      <div className="mt-3 rounded-xl bg-[#f6f8f7] px-4 py-3 text-sm">
        {item.reasons.map((reason) => (
          <p key={reason}>
            {reason.replace(
              "of 3 preferred skills",
              "of 3 reference skills (TypeScript, SQL, Python)",
            )}
          </p>
        ))}
        {item.duplicateOf && <p>Duplicate of {item.duplicateOf}</p>}
      </div>
      <Evidence item={item} />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4">
        <div className="text-sm text-[#50625c]">
          <p>{closingLabel(item, local)}</p>
          {item.expiresAt && (
            <p>Board listing expires {local(item.expiresAt)}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 py-1">
          {revealFit && (
            <button
              type="button"
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-[#f1efff] px-4 text-sm font-semibold text-[#443583] hover:bg-[#e8e4ff]"
              onClick={() => revealFit(item.id)}
            >
              <Sparkles aria-hidden size={15} />
              Review AI fit
            </button>
          )}
          <a
            className="inline-flex min-h-11 items-center gap-1 rounded-full bg-[#10191d] px-4 text-sm font-semibold text-white hover:bg-[#104f47]"
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            View on {providers[item.source].name}
            <span aria-hidden="true"> ↗</span>
          </a>
        </div>
      </div>
    </li>
  );
}

export function summary(result: Discovery) {
  if (result.status === "unavailable") return "All providers unavailable";
  if (!result.leads.length) return "No listings returned";
  const count = result.leads.filter(
    (item) => item.action === "confirmed",
  ).length;
  const explore = result.leads.filter(
    (item) => item.action === "review" || item.action === "likely",
  ).length;
  if (!count && explore)
    return explore === 1 ? "1 role to explore" : `${explore} roles to explore`;
  return count === 0
    ? "No confirmed matches"
    : count === 1
      ? "1 confirmed match"
      : `${count} confirmed matches`;
}
export function Results({
  preferences,
  fitPanel,
  revealFit,
  result,
  compare,
  busy,
  saved,
  comparison,
}: {
  result: Discovery;
  preferences: Profile | undefined;
  fitPanel: React.ReactNode;
  revealFit: (id: string) => void;
  compare: () => void;
  busy: boolean;
  saved: boolean;
  comparison: string | null;
}) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const term = query.trim().toLowerCase();
  const filtered = result.leads.filter(
    (item) =>
      (!group || group === item.action) &&
      [item.title, item.company, item.location, ...item.skills]
        .join(" ")
        .toLowerCase()
        .includes(term),
  );
  const available = result.status !== "unavailable";
  const alternate = result.profileId === "class-2027" ? "2028" : "2027";
  return (
    <div className="mt-3 grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        <div className="rounded-[24px] border border-[#e1e8e6] bg-white p-5 sm:p-6">
          <div className="text-sm text-[#50625c]">
            {saved ? "Saved search" : "Search result"} · Class of{" "}
            {result.profileId.slice(-4)} ·{" "}
            {result.scope === "india" ? "India" : "Worldwide remote"}
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4">
            <h2 className="text-[clamp(26px,3vw,34px)] leading-tight font-semibold tracking-[-0.04em]">
              {summary(result)}
            </h2>
            {available && result.leads.some((row) => row.cohorts?.length) && (
              <button
                className={button}
                type="button"
                disabled={busy}
                onClick={compare}
              >
                Compare with {alternate} →
              </button>
            )}
          </div>
          <p className="mt-2 text-sm text-[#50625c]">
            {available &&
              result.leads.length > 0 &&
              !result.leads.some((row) => row.cohorts?.length) && (
                <span className="mb-2 block">
                  No specific graduation years to compare. All classes have the
                  same results.
                </span>
              )}
            Checked {local(result.observedAt)} · Available until{" "}
            {local(new Date(expires(result)).toISOString())}
          </p>
          <a
            href="#coverage"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-[#006556] hover:underline lg:hidden"
          >
            View search coverage ↓
          </a>
          {comparison && (
            <p className="mt-2 rounded-lg bg-[#e1f2ec] px-4 py-3">
              {comparison}
            </p>
          )}
          {result.previous ? (
            <details className="mt-4 rounded-lg border border-[#c9d6d1] bg-white px-4">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold text-[#006556]">
                Previously seen · {result.previous.items.length} on Himalayas
              </summary>
              <p className="mb-3 text-sm text-[#50625c]">
                Last checked {local(result.previous.checkedAt)}. Himalayas
                limits refreshes. These links are separate from current matches.
                Check availability on the board.
              </p>
              <ul className="max-h-80 overflow-y-auto">
                {result.previous.items.map((item) => (
                  <li key={item.url} className="border-t border-[#d7ded8] py-2">
                    <a
                      className="block min-h-11 py-1 text-[#006556] hover:underline"
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <strong>{item.title} ↗</strong>
                      <span className="block text-sm text-[#50625c]">
                        {item.company} · {item.location}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          ) : (
            result.status === "partial" && (
              <p className="mt-4 rounded-lg bg-[#fff1d6] p-3 text-[#804600]">
                Partial results · See search coverage for source availability.
              </p>
            )
          )}
          {available ? (
            <details className="mt-3 text-sm">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold text-[#006556]">
                Screening summary · {result.leads.length} checked
              </summary>
              <p className="max-w-[65ch] whitespace-pre-wrap">
                {result.digest}
              </p>
            </details>
          ) : (
            <p className="mt-4">
              We couldn’t check any provider. Try a new search later.
            </p>
          )}
          {fitPanel}
        </div>
        {result.leads.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-[20px] border border-[#e1e8e6] bg-white p-2 text-sm">
            <label className="flex min-h-11 min-w-36 flex-1 items-center gap-2 px-2">
              <Search aria-hidden size={18} />
              <input
                type="search"
                aria-label="Search within results"
                placeholder="Role, company, skill or location"
                value={query}
                className="min-w-0 flex-1 placeholder:text-[#56635e]"
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <select
              aria-label="Filter results by decision"
              className="min-h-11 max-w-full flex-auto cursor-pointer rounded-xl bg-[#edf2ef] px-3 font-medium sm:flex-none"
              value={group}
              onChange={(e) => setGroup(e.target.value)}
            >
              <option value="">All decisions · {result.leads.length}</option>
              {dispositions.map((action) => {
                const n = result.leads.filter(
                  (r) => r.action === action,
                ).length;
                return n ? (
                  <option key={action} value={action}>
                    {labels[action]} · {n}
                  </option>
                ) : null;
              })}
            </select>
          </div>
        )}
        {(group || term) && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 text-sm">
            <span role="status">
              {filtered.length
                ? `Showing ${filtered.length} of ${result.leads.length}`
                : "No listings match these filters."}
            </span>
            <button
              type="button"
              className={button}
              onClick={() => {
                setQuery("");
                setGroup("");
              }}
            >
              Clear filters
            </button>
          </div>
        )}

        {dispositions.map((action) => {
          const rows = filtered.filter((row) => row.action === action);
          if (!rows.length) return null;
          const list = (
            <ol>
              {orderLeads(rows, preferences).map(({ lead: item, reasons }) => (
                <LeadRow
                  revealFit={
                    item.source === "jobicy" &&
                    result.policyVersion === "discovery-v2" &&
                    ["likely", "confirmed", "review"].includes(item.action)
                      ? revealFit
                      : undefined
                  }
                  key={item.id}
                  item={item}
                  interests={reasons}
                />
              ))}
            </ol>
          );
          if (action === "confirmed" || group || term)
            return (
              <div key={action} className="mt-5">
                {list}
              </div>
            );
          if (action === "likely")
            return (
              <div key={action} className="mt-6">
                <div className="mb-3 rounded-lg bg-[#e1f2ec] px-4 py-3 text-[#005548]">
                  <h3 className="font-semibold">
                    Likely matches · {rows.length}
                  </h3>
                  <p className="text-sm">
                    Verify the application window before applying.
                  </p>
                </div>
                {list}
              </div>
            );
          if (action === "review")
            return (
              <div key={action} className="mt-6">
                <div className="mb-3 rounded-lg bg-[#fff1d6] px-4 py-3 text-[#804600]">
                  <h3 className="font-semibold">
                    Questions for the employer · {rows.length}
                  </h3>
                  <p className="text-sm">
                    Use the questions under each role to confirm eligibility
                    before applying.
                  </p>
                </div>
                {list}
              </div>
            );
          return (
            <details key={action} className="border-t border-[#d7ded8]">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold text-[#006556] hover:underline">
                {labels[action]} · {rows.length}
              </summary>
              {list}
            </details>
          );
        })}
      </div>
      <CoveragePanel result={result} />
    </div>
  );
}
