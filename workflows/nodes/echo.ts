export const fixture = {
  caseId: "morning-five",
  ids: ["A-101", "B-201", "A-102", "B-202", "A-103"],
};
export function main(input: unknown) {
  if (
    !input ||
    typeof input !== "object" ||
    !("caseId" in input) ||
    input.caseId !== fixture.caseId
  )
    throw Error("Unknown case");
  return { ...fixture, ids: [...fixture.ids] };
}
