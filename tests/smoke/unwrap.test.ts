import { expect, test } from "vitest";
import { fixture } from "../../workflows/nodes/echo";
import { main } from "../../workflows/nodes/unwrap";

test("unwraps exactly one complete tool result", () => {
  expect(main({ results: [fixture] })).toEqual(fixture);
});
test.each([
  null,
  {},
  { results: [] },
  { results: [fixture, fixture] },
  { results: [{ ...fixture, ids: [] }] },
  { results: [{ ...fixture, caseId: "other" }] },
])("rejects incomplete or ambiguous tool result %#", (input) => {
  expect(() => main(input)).toThrow("Invalid tool result");
});
