import { z } from "zod";
import { fixture } from "../workflows/nodes/echo";
export const progress = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("started"), id: z.uuid() }),
  z.strictObject({
    kind: z.literal("step"),
    index: z.int(),
    status: z.enum(["started", "completed"]),
  }),
  z.strictObject({
    kind: z.literal("completed"),
    serviceMs: z.int().nonnegative().optional(),
    outputs: z.strictObject({
      caseId: z.literal(fixture.caseId),
      ids: z
        .array(z.string())
        .refine((ids) => JSON.stringify(ids) === JSON.stringify(fixture.ids)),
    }),
  }),
]);
