import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
const policy = workflow.split("  checks:")[0] ?? "";
const script = policy.split("run: |\n")[1] ?? "";
const bootstrap = "89bb801d983f0e3cff2d7197118d91ca68f0081c";
const first = "Establish TypeScript checks and verify Xpectrum execution";
const second = "Normalize opportunity feeds and merge duplicate listings";
function accepts(title: string, base = "later") {
  return (
    spawnSync("bash", ["-eo", "pipefail", "-c", script], {
      env: {
        ...process.env,
        GITHUB_EVENT_NAME: "pull_request",
        TITLE: title,
        BASE_SHA: base,
      },
    }).status === 0
  );
}
test("policy reads the base checkout and only permits the initial title during bootstrap", () => {
  expect(accepts(second, bootstrap)).toBe(false);
  expect(accepts(first, bootstrap)).toBe(true);
  expect(policy).toContain(
    `ref: \${{ github.event.pull_request.base.sha || github.sha }}`,
  );
  expect(accepts(second)).toBe(true);
  for (const title of ["Phase-02", "Codex", "unlisted", `${second}\nunlisted`])
    expect(accepts(title)).toBe(false);
});
