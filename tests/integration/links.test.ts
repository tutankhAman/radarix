import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { expect, test } from "vitest";

test("submission guides link to the judge, usage log and existing local files", () => {
  const review = readFileSync("README.md", "utf8");
  expect(review).toContain("/api/context-war");
  expect(review).toContain("PROMPTS.md");
  for (const path of [
    "README.md",
    "PROMPTS.md",
    "SUBMISSION.md",
    "context/architecture-and-flow.md",
    "context/context.md",
    "context/ui-ux.md",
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
