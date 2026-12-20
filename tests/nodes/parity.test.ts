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

test("Morning sends a stable daily slot and rejects a failed callback", () => {
  function run(name: "slot" | "receipt", input: unknown) {
    const code = readFileSync(`artifacts/${name}.js`, "utf8");
    expect(createHash("sha256").update(code).digest("hex")).toBe(
      manifest[name].sha256,
    );
    return runInNewContext(`${code}main(input)`, { input });
  }
  const { payload } = run("slot", {
    scheduled_for: "2026-12-20T09:02:00+05:30",
  });
  expect(JSON.parse(payload)).toMatchObject({
    caseId: "morning-five",
    slot: "2026-12-20T03:30:00.000Z",
  });
  const expected = {
    result: {
      caseId: "morning-five",
      runId: "run",
      requestId: "request",
      archiveStatus: "saved",
    },
  };
  const body = JSON.stringify(expected);
  expect(run("receipt", { body, status_code: 200 })).toEqual(expected);
  expect(() => run("receipt", { body, status_code: 401 })).toThrow(
    "callback unavailable",
  );
  expect(() => run("receipt", { body: "{}", status_code: 200 })).toThrow(
    "Missing scheduled result",
  );
});
