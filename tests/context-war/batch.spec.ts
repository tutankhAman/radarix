import { expect, type Page, test } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function upload(page: Page, prefix: string, count: number) {
  const cases = Array.from({ length: count }, (_, i) => ({
    case_id: `${prefix}-${String(i + 1).padStart(2, "0")}`,
    question: "Does Asha qualify for the Nexa drive?",
    documents: [
      { id: "P", text: "Nexa final policy: minimum CGPA 7.0." },
      {
        id: "T",
        text:
          i % 3 === 2
            ? "Registrar notice for Asha: CGPA pending."
            : `Official transcript, Asha: CGPA ${i % 3 === 0 ? 7.9 : 6.4}.`,
      },
    ],
  }));
  await button(page, "New review").click();
  await page
    .getByLabel("Review files")
    .setInputFiles({
      name: "reviews.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(cases)),
    });
  await button(page, `Evaluate ${count} cases`).click();
  await expect(
    page.getByRole("heading", { name: "Batch results" }),
  ).toBeVisible({ timeout: 12000 });
}
test("isolate new uploads, prioritize unresolved cases, filter and return to saved reviews", async ({
  page,
}) => {
  await page.goto("/");
  await upload(page, "EARLIER", 2);
  await upload(page, "LATEST", 30);
  const row = page.locator(".queue-row");
  await expect(row).toHaveCount(20);
  await expect(row.first()).toContainText("LATEST-03");
  await expect(page.getByRole("status")).toContainText("20 of 30");
  await button(page, "Show more cases").click();
  await expect(row).toHaveCount(30);
  await expect(page.getByText(/EARLIER-/)).toHaveCount(0);
  await page.getByLabel("Sort cases").selectOption("newest");
  await expect(row.first()).toContainText("LATEST-01");
  await button(page, "In review 10").click();
  await expect(row).toHaveCount(10);
  await page.getByLabel("Search cases").fill("latest-30");
  await expect(row).toHaveCount(1);
  await row.click();
  await expect(page.getByTestId("verdict")).toHaveText(
    "Insufficient information",
  );
  await page.goBack();
  await expect(row).toHaveCount(1);
  await page.getByLabel("Search cases").fill("LATEST-01");
  await expect(page.getByText("No matching cases")).toBeVisible();
  await button(page, "Clear filters").click();
  await expect(row).toHaveCount(20);
  await page.reload();
  await expect(button(page, "In review 10")).toBeVisible();
  await button(page, "View all saved cases").click();
  await expect(page.getByRole("status")).toContainText("20 of 32");
  await page.getByLabel("Search cases").fill("earlier");
  await expect(row).toHaveCount(2);
});
test("start with a sample and recover from an empty history filter on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await button(page, "Open sample case").click();
  await expect(page.getByTestId("verdict")).toHaveText("Eligible");
  await button(page, "History").click();
  await page.getByLabel("Search cases").fill("does-not-exist");
  await button(page, "Clear filters").click();
  await expect(
    page.getByRole("heading", { name: "Review history" }),
  ).toBeVisible();
  await expect(page.locator(".queue-row").first()).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
