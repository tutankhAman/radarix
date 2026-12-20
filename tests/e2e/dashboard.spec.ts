import { expect, test } from "@playwright/test";

test("dashboard metrics, chart drilldown, filters and back navigation", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Review activity" }),
  ).toBeVisible();
  await page.getByLabel("Activity period").selectOption("30");
  await page
    .locator('section:has(h2:text("Review activity")) button')
    .last()
    .click();
  await expect(
    page.getByRole("heading", { name: "Cases", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByLabel("Search cases").fill("CW-002");
  await page.getByRole("button", { name: /Official correction/ }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Ineligible");
  await page.goBack();
  await expect(page.getByLabel("Search cases")).toHaveValue("CW-002");
});
