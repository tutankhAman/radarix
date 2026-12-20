import { main as assemble, type Inputs } from "./output";
export function main(input: Pick<Inputs, "caseId" | "status" | "feedErrors">) {
  if (input.status !== "unavailable") throw Error("Expected full outage");
  return assemble({
    ...input,
    rows: [],
    inputCount: 0,
    merged: [],
    decisions: [],
    shortlist: [],
  });
}
