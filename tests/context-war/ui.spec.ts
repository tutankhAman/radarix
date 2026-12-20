import { expect, test } from "@playwright/test";

for (const width of [390, 1440]) {
  test(`audit and replay a placement decision at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const tap = (name: string) =>
      page.getByRole("button", { name, exact: true }).click();
    const verdict = page.getByTestId("verdict");
    await expect(verdict).toHaveText("Eligible");
    await tap("Inspect D3");
    await expect(page.getByRole("dialog").locator("mark")).toContainText("7.2");
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "Inspect D3", exact: true }),
    ).toBeFocused();
    await tap("Change one fact");
    await tap("Lower CGPA to 6.9");
    await tap("Run again");
    await expect(verdict).toHaveText("Ineligible");
    await expect(page.getByText("Dropped D5")).toBeVisible();
    await tap("Reset");
    await expect(verdict).toHaveText("Eligible");
    await tap("Paste JSON");
    const editor = page.getByLabel("Case JSON");
    const sample = JSON.parse(await editor.inputValue());
    sample.documents.push(sample.documents[0]);
    await editor.fill(JSON.stringify(sample));
    await tap("Evaluate case");
    await expect(page.getByRole("dialog")).toContainText("Duplicate record ID");
    sample.documents.pop();
    sample.documents = sample.documents.filter(
      ({ id }: { id: string }) => id !== "D5",
    );
    await editor.fill(JSON.stringify(sample));
    await tap("Evaluate case");
    await expect(verdict).toHaveText("Insufficient information");
    await tap("API");
    await expect(page.getByRole("dialog")).toContainText("insufficient_info");
    await page.keyboard.press("Escape");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  });
}

test("retry keeps the selected packet and its complete searchable record set", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("verdict")).toHaveText("Eligible");
  await page.route(
    "**/api/context-war?*",
    (route) =>
      route.fulfill({ status: 503, json: { error: "Try again shortly." } }),
    { times: 1 },
  );
  await page.getByRole("button", { name: /Official correction/ }).click();
  await expect(page.getByRole("alert")).toContainText("Try again shortly");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Ineligible");
  await page.getByRole("button", { name: "All records" }).click();
  await page.getByRole("searchbox").fill("T2");
  await page.getByRole("button", { name: /T2.*correction/i }).click();
  await expect(page.getByRole("dialog")).toContainText("7.3");
});
