import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { evaluateCase } from "../../scripts/decision-run";

test("campus dashboard supports exploring evidence and replaying an unchanged run", async ({
  page,
}) => {
  const { result } = await evaluateCase("multiple-match");
  await page.route("**/api/profile", (r) => r.fulfill({ json: null }));
  let calls = 0;
  await page.route("**/api/runs**", (r) => {
    calls++;
    return r.fulfill({
      json: {
        result: {
          ...result,
          requestId: r.request().postDataJSON().requestId,
          runId: crypto.randomUUID(),
          archiveStatus: "saved",
        },
      },
    });
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const button = (name: string | RegExp) => page.getByRole("button", { name });
  await button("Use sample profile").click();
  await page.getByLabel("Activity period").selectOption("30");
  const days = button(/^Open .* digest,/);
  await expect(days).toHaveCount(30);
  await days.last().focus();
  await page.keyboard.press("ArrowLeft");
  await expect(days.nth(28)).toBeFocused();
  await days.first().focus();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog");
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await page.getByLabel("Open daily digest").selectOption({ index: 1 });
  await expect(panel).toContainText("Digest · 18 Dec");
  await button("Close panel").click();
  await button("View all 104").click();
  await page.getByLabel("Search opportunities").fill("Monsoon Grid");
  await page.getByLabel("Filter opportunities").selectOption("Campus");
  await expect(page.getByLabel("Search opportunities")).toHaveValue(
    "Monsoon Grid",
  );
  await page
    .locator("#opportunities")
    .getByRole("button", { name: /Full Stack Engineering Intern/ })
    .click();
  await expect(panel).toContainText("Your preferences");
  await expect(panel).toContainText("Campus screening");
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => [
      v.id,
      v.nodes[0]?.html,
    ]),
  ).toEqual([]);
  await button("Close panel").click();
  await button("Review inbox").click();
  await expect(panel.locator("summary")).toHaveCount(result.reviewQueue.length);
  await page.goBack();
  await expect(panel).toBeHidden();
  await expect(page.getByLabel("Search opportunities")).toHaveValue(
    "Monsoon Grid",
  );
  await page.goForward();
  await expect(panel).toContainText("Review inbox");
  await button("Close panel").click();
  await button("Run radar").click();
  await expect(
    page.getByText("No changes since your last complete campus run."),
  ).toBeVisible();
  await page.reload();
  await button("Run history").click();
  await expect(panel.getByText("Open run archive")).toBeVisible();
  await button("Close panel").click();
  let searches = 0;
  await page.route("**/api/discovery/**", (route) => {
    searches++;
    return route.abort();
  });
  const modes = page.getByRole("navigation", { name: "Discovery mode" });
  const synthetic = modes.getByRole("link", { name: "Synthetic discovery" });
  const live = modes.getByRole("link", { name: "Live discovery" });
  await expect(synthetic).toHaveAttribute("aria-current", "page");
  await button("View all 104").click();
  await page.getByLabel("Search opportunities").fill("Monsoon");
  await page.getByLabel("Filter opportunities").selectOption("Campus");
  await live.click();
  await expect(live).toHaveAttribute("aria-current", "page");
  await expect(page.getByText(/Sample profile · Class of 2027/)).toBeVisible();
  await synthetic.focus();
  await page.keyboard.press("Enter");
  await expect(synthetic).toHaveAttribute("aria-current", "page");
  await expect(page.getByText(/32 campus/i)).toBeVisible();
  await expect(page.getByLabel("Search opportunities")).toHaveValue("Monsoon");
  await expect(page.getByLabel("Filter opportunities")).toHaveValue("Campus");
  expect(searches).toBe(0);
  expect(calls).toBe(2);
});
