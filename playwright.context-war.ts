import { defineConfig } from "@playwright/test";

const baseURL = process.env.CW_URL ?? "http://127.0.0.1:8795";
export default defineConfig({
  testDir: "tests/context-war",
  outputDir: "artifacts/context-war/playwright",
  testMatch: "**/*.spec.ts",
  ...(process.env.CW_URL
    ? {}
    : {
        webServer: {
          command: "bun run cw:preview",
          url: `${baseURL}/api/examples`,
        },
      }),
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
});
