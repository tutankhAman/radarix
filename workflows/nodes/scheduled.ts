import { main as echo } from "./echo";
export function main(input: unknown) {
  if (
    !input ||
    typeof input !== "object" ||
    !("errorType" in input) ||
    typeof input.errorType !== "string" ||
    !input.errorType.trim()
  )
    throw Error("Missing tool failure");
  return { ...echo({ caseId: "morning-five" }), route: "standalone" };
}
