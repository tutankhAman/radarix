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
  await page.goto("/probe");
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
  await expect(page.getByLabel("Access token")).toHaveCount(0);
  await page.route("**/api/runs", (route) => route.fulfill({ status: 503 }));
  const response = page.waitForResponse("**/api/runs");
  await page.getByRole("button", { name: /Run check/ }).click();
  expect([401, 503]).toContain((await response).status());
  await expect(page.getByRole("status")).toContainText(/unavailable|denied/i);
});
for (const scenario of ["success", "interrupted", "stale", "conflicting"]) {
  test(`synthetic proxy response ${scenario}`, async ({ page }) => {
    await page.route("**/api/runs", (route) => {
      const id = route.request().postDataJSON().requestId;
      const frames: unknown[] = [{ kind: "started", id }];
      if (scenario === "conflicting")
        frames.push({ kind: "started", id: crypto.randomUUID() });
      if (scenario !== "interrupted")
        frames.push({
          kind: "completed",
          outputs: {
            caseId: "morning-five",
            ids: ["A-101", "B-201", "A-102", "B-202", "A-103"],
          },
        });
      return route.fulfill({
        headers: { "x-request-id": scenario === "stale" ? "old" : id },
        body: frames.map((f) => `${JSON.stringify(f)}\n`).join(""),
      });
    });
    await page.goto("/probe");
    await expect(page.getByLabel("Access token")).toHaveCount(0);
    await page.getByRole("button", { name: /Run check/ }).click();
    await expect(page.getByRole("status")).toContainText(
      scenario === "success" ? "Verified" : "interrupted",
    );
  });
}
