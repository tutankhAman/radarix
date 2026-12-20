import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:8787";
export default defineConfig({
  testDir: "tests/e2e",
  webServer: { command: "bun run preview", url: `${baseURL}/api/health` },
  use: { baseURL, video: "on", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { browserName: "chromium" } },
    {
      name: "mobile",
      use: { browserName: "webkit", viewport: { width: 375, height: 812 } },
    },
  ],
});
