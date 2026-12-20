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
test("scheduled node preserves the direct result without manufacturing missing rows", () => {
  const code = readFileSync("artifacts/unwrap.js", "utf8");
  expect(createHash("sha256").update(code).digest("hex")).toBe(
    manifest.unwrap.sha256,
  );
  const row = main({ caseId: "morning-five" });
  expect(runInNewContext(`${code}main({results:[row]})`, { row })).toEqual(row);
  expect(() => runInNewContext(`${code}main({results:[]})`)).toThrow(
    "Invalid tool result",
  );
});
test("standalone fallback runs the same fixture and discloses its path", () => {
  const code = readFileSync("artifacts/scheduled.js", "utf8");
  expect(createHash("sha256").update(code).digest("hex")).toBe(
    manifest.scheduled.sha256,
  );
  expect(runInNewContext(`${code}main({errorType:'ToolError'})`)).toEqual({
    ...main({ caseId: "morning-five" }),
    route: "standalone",
  });
});
