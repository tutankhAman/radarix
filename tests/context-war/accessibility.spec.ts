import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("review, proof audit and editor have accessible controls", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Draft vs. final policy/ }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Eligible");
  await page.getByText("Test evidence", { exact: true }).click();
  const check = async () => {
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.map(({ id, nodes }) => [
        id,
        nodes.map((n) => [n.target, n.failureSummary]),
      ]),
    ).toEqual([]);
  };
  await check();
  await page.getByRole("button", { name: "Change one fact" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await check();
});
