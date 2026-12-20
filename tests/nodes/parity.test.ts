import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, test } from "vitest";
import manifest from "../../workflows/manifest.json";
import { main } from "../../workflows/nodes/echo";

const js = readFileSync("artifacts/echo.js", "utf8");
test("pinned canvas artifact matches the fixture and rejects bad inputs", () => {
  expect(createHash("sha256").update(js).digest("hex")).toBe(
    manifest.echo.sha256,
  );
  const input = { caseId: "morning-five" };
  expect(runInNewContext(`${js}main(input)`, { input })).toEqual(main(input));
  expect(() => runInNewContext(`${js}main({})`)).toThrow("Unknown case");
});
test("the native schedule needs no inputs and matches the form", () => {
  const code = readFileSync("artifacts/scheduled.js", "utf8");
  expect(runInNewContext(`${code}main()`)).toEqual(
    main({ caseId: "morning-five" }),
  );
  expect(createHash("sha256").update(code).digest("hex")).toBe(
    manifest.scheduled.sha256,
  );
});
