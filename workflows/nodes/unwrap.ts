import { fixture } from "./echo";
export function main(input: unknown) {
  if (
    input &&
    typeof input === "object" &&
    "results" in input &&
    Array.isArray(input.results) &&
    input.results.length === 1
  ) {
    const row: unknown = input.results[0];
    if (
      row &&
      typeof row === "object" &&
      "caseId" in row &&
      row.caseId === fixture.caseId &&
      "ids" in row &&
      Array.isArray(row.ids) &&
      row.ids.length === fixture.ids.length &&
      row.ids.every((v, i) => v === fixture.ids[i])
    )
      return { caseId: row.caseId, ids: row.ids };
  }
  throw Error("Invalid tool result");
}
