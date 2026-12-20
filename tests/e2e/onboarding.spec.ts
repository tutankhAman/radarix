import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { evaluateCase } from "../../scripts/decision-run";

async function accessible(page: Page) {
  await expect(page.locator("h1")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => [
      v.id,
      v.nodes[0]?.html,
    ]),
  ).toEqual([]);
}
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
test("one click sample launches only the fixed case and reopens locally", async ({
  page,
}) => {
  const { result } = await evaluateCase("multiple-match");
  let calls = 0;
  await page.route("**/api/**", (route) => {
    calls++;
    const req = route.request(),
      body = req.postDataJSON();
    expect(body).toEqual({
      caseId: "multiple-match",
      requestId: expect.any(String),
    });
    expect(req.headers().authorization).toBeUndefined();
    return route.fulfill({
      json: {
        result: {
          ...result,
          requestId: body.requestId,
          runId: crypto.randomUUID(),
          archiveStatus: "saved",
        },
      },
    });
  });
  await page.goto("/");
  await accessible(page);
  expect(calls).toBe(0);
  await button(page, "Use sample profile").click();
  await expect(page.getByRole("heading", { name: /Mira/ })).toBeVisible();
  await expect(page.getByText(/32 campus/i)).toBeVisible();
  await accessible(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: /Mira/ })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Judge evaluation" }),
  ).toHaveAttribute("href", "/judge");
  await button(page, "Edit profile").click();
  await button(page, "Cancel").click();
  await button(page, "Reset profile").click();
  await button(page, "Forget profile").click();
  await expect(button(page, "Set up my radar")).toBeVisible();
  await page.reload();
  await expect(button(page, "Set up my radar")).toBeVisible();
  expect(calls).toBe(1);
});
test("a personal setup survives a failed run, rare preferences, edits and reload", async ({
  page,
}) => {
  let calls = 0;
  await page.route("**/api/**", (route) => {
    calls++;
    expect(route.request().postDataJSON()).toEqual({
      caseId: "multiple-match",
      requestId: expect.any(String),
    });
    return route.fulfill({ status: 503 });
  });
  await page.goto("/");
  await button(page, "Set up my radar").click();
  await page.getByLabel("First name").fill("Juniper");
  await page.getByLabel("Graduation year").selectOption("2032");
  await page.getByLabel("Field of study").selectOption("Design");
  await page.getByLabel("City").fill("Pune");
  await accessible(page);
  await button(page, "Continue").click();
  await button(page, "Design").click();
  await button(page, "Scholarship").click();
  await button(page, "Hybrid").click();
  await page.getByLabel("Add a skill").fill("Stone carving");
  await page.getByLabel("Add a skill").press("Enter");
  await accessible(page);
  await button(page, "Continue").click();
  await expect(page.getByText(/Stone carving/)).toBeVisible();
  await accessible(page);
  expect(calls).toBe(0);
  await button(page, "Launch my radar").click();
  await expect(page.getByRole("heading", { name: /Juniper/ })).toBeVisible();
  await expect(page.getByText(/Closest alternatives/)).toBeVisible();
  await expect(page.getByText(/Creative Arts Scholarship/)).toBeVisible();
  await accessible(page);
  await button(page, "Edit profile").click();
  await page.getByLabel("First name").fill("Jo");
  await button(page, "Continue").click();
  await button(page, "Continue").click();
  await button(page, "Save changes").click();
  await page.reload();
  await expect(page.getByRole("heading", { name: /Jo/ })).toBeVisible();
  expect(calls).toBe(1);
});
