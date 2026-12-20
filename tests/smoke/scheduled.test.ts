import { expect, test } from "vitest";
import { fixture } from "../../workflows/nodes/echo";
import { main } from "../../workflows/nodes/scheduled";

test("a failed nested tool invokes the shared probe with explicit provenance", () => {
  expect(main({ errorType: "ToolError" })).toEqual({
    ...fixture,
    route: "standalone",
  });
  expect(() => main({})).toThrow("Missing tool failure");
});
