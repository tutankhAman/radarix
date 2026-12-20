import type { main as merge } from "../../workflows/nodes/merge";
export type Group = ReturnType<typeof merge>["records"][number];
export type Dated = {
  group: Group;
  state: "expired" | "open" | "held";
  deadlineMs: number | null;
};
export type Evidence = {
  key: string;
  sourceId: string | null;
  field: string;
  observed: string | null;
};
export type DecisionBase = { group: Group; evidence: Evidence[] };
export type Held = DecisionBase & {
  state: "held";
  reasonCode:
    | "DEADLINE_UNCLEAR"
    | "ELIGIBILITY_MISSING"
    | "ELIGIBILITY_UNCLEAR"
    | "SOURCE_CONFLICT"
    | "INCOMPLETE";
  question: string;
};
export type Excluded = DecisionBase & {
  state: "excluded";
  reasonCode: "EXPIRED" | "INELIGIBLE";
  reason: string;
};
export type Eligible = DecisionBase & { state: "eligible"; year: number };
export type Decision = Eligible | Held | Excluded;

export type Contribution = { rule: string; points: number; reason: string };
export type Ranked = {
  key: string;
  sourceId: string;
  canonicalId: string;
  title: string;
  organizer: string;
  type: string;
  sourceUrl: string;
  deadline: string;
  eligibility: string;
  year: number;
  fitScore: number;
  contributions: Contribution[];
  whyItFits: string;
  reviewStatus: "clear";
  action: "shortlisted";
  evidence: Evidence[];
};
