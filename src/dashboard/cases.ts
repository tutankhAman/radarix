import {
  CheckCircle2,
  CircleMinus,
  FileQuestion,
  ScanLine,
} from "lucide-react";
import type { Entry } from "../app/workspace";
import type { Decision } from "../types";

export const labels = {
  eligible: "Eligible",
  insufficient_info: "In review",
  ineligible: "Ineligible",
};
const titles: Record<string, string> = {
  "CW-001": "Draft vs. final policy",
  "CW-002": "Official correction",
  "CW-003": "Conflicting grades",
};

export type Filter = {
  decision?: Decision;
  day?: [number, number];
  history?: boolean;
};
export type CaseActions = {
  items: Entry[];
  open: (item: Entry) => void;
  browse: (filter: Filter) => void;
  create: (files?: File[]) => void;
};
export const metrics = [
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
export const formatDate = (at: number) =>
  new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
export function describeCase(item: Entry) {
  const { question, case_id } = item.packet;
  const match = question.match(/^Does (.+) qualify for the (.+) drive\?$/);
  return {
    title: match ? `${match[1]} · ${match[2]}` : question,
    subtitle: item.sample && titles[case_id] ? titles[case_id] : case_id,
  };
}
