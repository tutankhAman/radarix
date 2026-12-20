import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { expect, test } from "vitest";

test("the journal links to the public workflow, release examples and valid local files", () => {
  const journal = readFileSync("OPPORTUNITY-RADAR.md", "utf8");
  const review = readFileSync("README.md", "utf8");
  expect(review).toContain("/api/context-war");
  expect(review).toContain("PROMPTS.md");
  expect(journal).toContain("https://cloud.xpectrum.dev/import/");
  for (const item of ["morning-five", "feed-a-down", "both-down", "empty"])
    expect(journal).toContain(`docs/evidence/${item}.json`);
  for (const path of [
    "README.md",
    "OPPORTUNITY-RADAR.md",
    "PROMPTS.md",
    ...readdirSync("docs")
      .filter((f) => f.endsWith(".md"))
      .map((f) => `docs/${f}`),
  ]) {
    const markdown = readFileSync(path, "utf8");
    for (const [, link] of markdown.matchAll(/\]\(([^)]+)\)/g)) {
      if (!link || link.startsWith("https://") || link.startsWith("#"))
        continue;
      const dest = resolve(dirname(path), link.split("#")[0] ?? "");
      expect(dest.startsWith(`${process.cwd()}${sep}`)).toBe(true);
      expect(existsSync(dest), `${path} links to missing ${link}`).toBe(true);
    }
  }
});
