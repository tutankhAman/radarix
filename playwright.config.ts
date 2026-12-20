import { defineConfig } from "@playwright/test";

const port = 18795;
const baseURL = process.env.CW_URL ?? `http://127.0.0.1:${port}`;
export default defineConfig({
  workers: 3,
  testDir: "tests/e2e",
  outputDir: "artifacts/context-war/playwright",
  testMatch: "**/*.spec.ts",
  ...(process.env.CW_URL
    ? {}
    : {
        webServer: {
          command: `bunx wrangler dev --local --port ${port}`,
          url: `${baseURL}/api/examples`,
        },
      }),
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
});
