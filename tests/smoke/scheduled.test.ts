import { expect, test } from "vitest";
import { fixture } from "../../workflows/nodes/echo";
import { main } from "../../workflows/nodes/scheduled";

test("the standalone schedule runs the synthetic probe directly", () => {
  expect(main()).toEqual(fixture);
});
