import { expect, test } from "vitest";
import { main } from "../../workflows/nodes/echo";

test("synthetic morning case retains every source in arrival order", () => {
  expect(main({ caseId: "morning-five" })).toEqual({
    caseId: "morning-five",
    ids: ["A-101", "B-201", "A-102", "B-202", "A-103"],
  });
});
test.each([undefined, null, {}, { caseId: "unknown" }])(
  "rejects %j",
  (value) => {
    expect(() => main(value)).toThrow("Unknown case");
  },
);
