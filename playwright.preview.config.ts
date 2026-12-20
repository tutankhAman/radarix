import { defineConfig } from "@playwright/test";
import config from "./playwright.config";

const { webServer: _local, ...shared } = config;
export default defineConfig({
  ...shared,
  globalSetup: "./scripts/check-assets.ts",
  outputDir: "test-results/preview",
  use: {
    ...shared.use,
    baseURL: "https://sprout-radar-probe.tutankhaman.workers.dev",
  },
});
