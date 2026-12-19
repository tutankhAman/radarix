import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("check the Worker without live credentials", async ({
  page,
  request,
}, info) => {
  expect(await (await request.get("/api/health")).json()).toEqual({
    status: "ok",
  });
  expect((await request.post("/api/health")).status()).toBe(405);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Morning check" }),
  ).toBeVisible({ timeout: 1500 });
  await page.screenshot({ path: info.outputPath("check.png"), fullPage: true });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByLabel("Access token").fill("test-only");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toContainText(/unavailable|denied/i);
});
