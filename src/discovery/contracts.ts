import { years } from "../onboarding/profile";
import type { DescriptionEvidence } from "./evidence";
export const sources = [
  "jobicy",
  "himalayas",
  "greenhouse",
  "ashby",
  "lever",
] as const;
export type Source = (typeof sources)[number];
export type Scope = "india" | "worldwide";
export type Profile = `class-${(typeof years)[number]}`;
export const cohorts = years.map((year) => `class-${year}` as const);
export type Evidence = "yes" | "no" | "unknown";
export type Listing = {
  fitHash?: string;
  details?: DescriptionEvidence | undefined;
  source: Source;
  id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  publishedAt: string;
  expiresAt: string | null;
  deadline: string | null;
  region: Evidence;
  cohorts: number[] | null;
  skills: string[];
  role: "internship" | "entry-level" | "junior";
};
export type Coverage = {
  source: Source;
  checkedAt: string;
  status: "ok" | "empty" | "failed" | "throttled" | "stale" | "rejected";
  truncated: boolean;
  missingBoards?: number | undefined;
  pagesRead?: number | undefined;
  omitted?: number;
  refreshFailure?: "failed" | "throttled" | undefined;
  pageFailure?: "throttled" | "failed" | "rejected" | undefined;
  rejected: number;
  expired?: number;
  expiring?: number;
  internshipFailure?: "throttled" | "failed" | "rejected" | undefined;
  overlaps?: number;
  retryAfter: number | null;
};
export type Batch = Coverage & { listings: Listing[] };
export type Action =
  "confirmed" | "likely" | "review" | "expired" | "excluded" | "duplicate";
export type Lead = Listing & {
  action: Action;
  reasons: string[];
  score: number | null;
  duplicateOf: string | null;
};
export type Discovery = {
  previous?:
    | {
        checkedAt: string;
        items: {
          company: string;
          title: string;
          location: string;
          url: string;
          expiresAt: string;
        }[];
      }
    | undefined;
  requestId: string;
  runId: string;
  profileId: Profile;
  scope: Scope;
  observedAt: string;
  validUntil: string;
  policyVersion: string;
  status: "complete" | "partial" | "unavailable";
  coverage: Coverage[];
  leads: Lead[];
  digest: string;
};

export function completeCoverage(c: Coverage) {
  return (
    !c.internshipFailure &&
    !c.pageFailure &&
    !c.missingBoards &&
    !c.refreshFailure &&
    (c.status === "ok" || c.status === "empty")
  );
}
