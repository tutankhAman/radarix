import { mkdirSync, readFileSync } from "node:fs";
import { chromium, webkit } from "@playwright/test";
import { z } from "zod";
import { measure } from "../src/measurement";

const token = z
  .string()
  .min(32)
  .parse(JSON.parse(readFileSync("private/preview.json", "utf8")).PROBE_TOKEN);
const origin = "https://sprout-radar-probe.tutankhaman.workers.dev";
for (const browserType of [chromium, webkit]) {
  const browser = await browserType.launch();
  try {
    const dir = `private/live-${browserType.name()}`;
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const viewport =
      browserType === chromium
        ? { width: 1280, height: 800 }
        : { width: 375, height: 812 };
    const page = await browser.newPage({
      viewport,
      recordVideo: { dir, size: viewport },
    });
    await page.goto(`${origin}/probe`);
    if (new URL(page.url()).origin !== origin)
      throw Error("Unexpected preview origin");
    if (await page.locator('input[type="password"]').count())
      throw Error("Unexpected token prompt");
    const response = page.waitForResponse(`${origin}/api/runs`);
    const start = performance.now();
    await page.getByRole("button", { name: /Run check/ }).click();
    const res = await response;
    const body = await res.text();
    if (body.includes(token) || body.includes("xpectrum_"))
      throw Error("Private data in response");
    const result = measure(body, Math.ceil(performance.now() - start));
    if (result.kind !== "completed")
      throw Error(`Invalid workflow result (HTTP ${res.status})`);
    await page
      .getByText(`Verified all five IDs · Run ${result.runId}`, { exact: true })
      .waitFor();
    await page.screenshot({ path: `${dir}/result.png`, fullPage: true });
    console.info(browserType.name(), result);
    await page.close();
  } finally {
    await browser.close();
  }
}
