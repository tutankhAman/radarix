import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("review, proof audit and editor have accessible controls", async ({
  page,
}) => {
  const check = async () => {
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.map(({ id, nodes }) => [
        id,
        nodes.map((n) => [n.target, n.failureSummary]),
      ]),
    ).toEqual([]);
  };
  await page.goto("/");
  await page.getByRole("button", { name: "New review", exact: true }).waitFor();
  await check();
  await page.getByRole("button", { name: "New review", exact: true }).click();
  await page.getByRole("dialog").waitFor();
  await check();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Draft vs. final policy/ }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Eligible");
  await page.getByRole("button", { name: "Evidence", exact: true }).click();
  await check();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await page.getByText("Test evidence", { exact: true }).click();
  await check();
  await page.getByRole("button", { name: "Change one fact" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await check();
});
