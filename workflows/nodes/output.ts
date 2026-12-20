import type { FeedError } from "../../src/contracts/feed";
import { object } from "../../src/contracts/feed";
import type { Decision, Ranked } from "../../src/contracts/result";
import { main as bind } from "./context";
import { main as deadline } from "./deadline";
import { type Coverage, main as digest } from "./digest";
import { main as eligibility } from "./eligibility";
import { main as merge } from "./merge";
import type { Listing } from "./normalize";
import { main as rank } from "./rank";
import { main as score } from "./score";
export type Inputs = {
  caseId: string;
  status: Coverage;
  feedErrors: FeedError[];
  rows: Listing[];
  inputCount: number;
  decisions: Decision[];
  shortlist: Ranked[];
  merged: ReturnType<typeof merge>["merged"];
  reply?: unknown;
  runId?: string;
  requestId?: string;
};
function base(row: Listing, canonicalId: string) {
  const {
    key,
    sourceId,
    title,
    organizer,
    type,
    deadline,
    eligibility,
    sourceUrl,
  } = row;
  return {
    key,
    sourceId,
    title,
    organizer,
    type,
    deadline,
    eligibility,
    sourceUrl,
    canonicalId,
    fitScore: null,
    whyItFits: null,
  };
}
function omit(item: Exclude<Decision, { state: "eligible" }>) {
  const { group, evidence, reasonCode } = item;
  const fields = {
    ...base(group.chosen, group.canonicalId),
    evidence,
    reasonCode,
  };
  return item.state === "held"
    ? {
        ...fields,
        action: "held" as const,
        reviewStatus: "held" as const,
        question: item.question,
        reason: item.question,
      }
    : {
        ...fields,
        action: "excluded" as const,
        reviewStatus: "clear" as const,
        reason: item.reason,
      };
}
function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a))
    return (
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((v, i) => equal(v, b[i]))
    );
  if (!object(a) || !object(b)) return false;
  return (
    Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every((k) => Object.hasOwn(b, k) && equal(a[k], b[k]))
  );
}
function requireValid(valid: boolean) {
  if (!valid) throw Error("Decision reconciliation failed");
}
export function main(input: Inputs) {
  const {
    caseId,
    status,
    feedErrors,
    inputCount,
    decisions,
    merged,
    shortlist,
  } = input;
  const { profileId, referenceTime, policyVersion } = bind({ caseId });
  requireValid(
    new Set(feedErrors.map((e) => e.feed)).size === feedErrors.length &&
      feedErrors.length <= 2,
  );
  requireValid(
    status ===
      (feedErrors.length === 2
        ? "unavailable"
        : feedErrors.length === 1
          ? "partial"
          : "complete"),
  );
  requireValid(status !== "unavailable" || inputCount === 0);
  const rebuilt = merge({ rows: input.rows });
  const checked = eligibility({
    ...deadline({ records: rebuilt.records, referenceTime }),
    profileId,
  });
  requireValid(equal(checked.decisions, decisions));
  const expected = rank(score(checked)).shortlist;
  requireValid(equal(expected, shortlist));
  const mirrors = new Map(merged.map((m) => [m.key, m]));
  const seen = new Set<string>();
  const omitted = decisions.flatMap((item) =>
    item.state === "eligible" ? [] : [omit(item)],
  );
  const duplicates = decisions.flatMap(({ group }) => {
    const { chosen, canonicalId, members } = group;
    requireValid(chosen.key === canonicalId && equal(members[0], chosen));
    return members.flatMap((row) => {
      requireValid(
        !seen.has(row.key) && !feedErrors.some((e) => e.feed === row.feed),
      );
      seen.add(row.key);
      if (row.key === canonicalId) return [];
      const link = mirrors.get(row.key);
      if (!link || link.canonicalId !== canonicalId)
        throw Error("Unlinked mirror");
      return [
        {
          ...base(row, canonicalId),
          action: "merged" as const,
          reviewStatus: "clear" as const,
          reasonCode: "DUPLICATE" as const,
          reason: `Matched by ${link.reason}. Selected ${canonicalId} by ${group.selection}.`,
          evidence: [
            {
              key: row.key,
              sourceId: row.sourceId,
              field: link.reason,
              observed:
                link.reason === "roleId"
                  ? row.roleId
                  : link.reason === "url"
                    ? row.canonicalUrl
                    : row.title,
            },
          ],
        },
      ];
    });
  });
  const omissions = [...omitted, ...duplicates];
  const records = [...expected, ...omissions];
  requireValid(
    seen.size === inputCount &&
      records.length === inputCount &&
      equal(rebuilt.merged, merged) &&
      new Set(records.map((r) => r.key)).size === inputCount,
  );
  const reviewQueue = omitted.filter((r) => r.action === "held");
  const briefing = digest({ shortlist: expected, status, reply: input.reply });
  return {
    result: {
      caseId,
      profileId,
      policyVersion,
      referenceTime,
      workflowVersion: "synthetic-decisions-v1",
      runId: input.runId ?? null,
      requestId: input.requestId ?? null,
      parentRunId: null,
      status,
      inputCount,
      distinctCount: decisions.length,
      records,
      shortlist: expected,
      reviewQueue,
      omissions,
      feedErrors,
      ...briefing,
      archiveStatus: "not-configured" as const,
    },
  };
}
