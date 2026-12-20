import { z } from "zod";

const nonempty = z
  .string()
  .min(1)
  .refine((s) => s.trim().length > 0);
export const packetSchema = z
  .object({
    case_id: nonempty,
    question: nonempty,
    documents: z.array(z.object({ id: nonempty, text: nonempty })).min(1),
  })
  .superRefine(({ documents }, ctx) => {
    const seen = new Set<string>();
    documents.forEach(({ id }, i) => {
      if (seen.has(id))
        ctx.addIssue({
          code: "custom",
          path: ["documents", i, "id"],
          message: "Duplicate record ID",
        });
      seen.add(id);
    });
  });
export type Packet = z.infer<typeof packetSchema>;
export type Decision = "eligible" | "ineligible" | "insufficient_info";
export type Answer = {
  case_id: string;
  decision: Decision;
  evidence: string[];
};
export type Review = Answer & {
  audit?: {
    id: string;
    decision: Decision;
    evidence: string[];
    summary: string;
  }[];
  summary: string;
  checks: {
    label: string;
    status: "pass" | "fail" | "missing" | "conflict";
    detail: string;
    ids: string[];
  }[];
  records: {
    id: string;
    reason: string;
    quote: string;
    kind?: RecordInfo["kind"];
    replacedBy?: string[];
    supersedes?: string[];
  }[];
  guidance?: {
    text: string;
    trial?: { id: string; text: string; decision: Decision };
  }[];
  verification?: { valid: boolean; messages: string[] };
  engine?: "local" | "hybrid" | "fallback";
};
export type Clause = {
  waived?: boolean;
  alternative?: Clause;
  branchCutoff?: { branches: string[]; minimum: number };
  key: string;
  op: ">=" | ">" | "<=" | "<" | "=" | "in" | "not_in";
  value: number | string | string[];
  label: string;
};
export type Fact = { key: string; value: number | string | null };
export type RecordInfo = {
  id: string;
  kind: "final" | "draft" | "amendment" | "official" | "correction" | "other";
  clauses: Clause[];
  facts: Fact[];
  supersedes: string[];
  quote: string;
  reason: string;
};
export type Extracted = { packet: Packet; records: RecordInfo[] };
