export const fields = [
  "cohort",
  "deadline",
  "degree",
  "branch",
  "enrollment",
  "skills",
  "experience",
  "authorization",
] as const;
export type Field = (typeof fields)[number];
export type DescriptionEvidence = {
  state: "read" | "missing" | "truncated";
  closing: "instant" | "date" | "rolling" | "unknown" | "conflict";
  date: string | null;
  open: boolean;
  conflict: boolean;
  findings: {
    field: Field;
    value: string;
    quote: string;
    strength: "required" | "preferred" | "unclear" | "explicit";
  }[];
};
export type Extraction = {
  details: DescriptionEvidence;
  cohorts: number[] | null;
  deadline: string | null;
  skills: string[];
};
