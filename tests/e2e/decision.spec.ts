import { expect, type Page, test } from "@playwright/test";

const control = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
test("eligible review states the measured facts, then missing evidence can be supplied from the verdict", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 790 });
  await page.goto("/");
  await page.getByRole("button", { name: /Draft vs. final policy/ }).click();
  const verdict = page.getByTestId("verdict");
  await expect(verdict).toHaveText("Eligible");
  await expect(page.getByLabel("Decision summary")).toContainText(
    /CGPA.*7.2.*minimum.*7.*no active backlogs/i,
  );
  await control(page, "Change one fact").press("Enter");
  await page
    .getByRole("combobox", { name: "Record", exact: true })
    .selectOption("D5");
  await control(page, "Run without D5").press("Enter");
  await expect(verdict).toHaveText("Insufficient information");
  await expect(verdict).toBeFocused();
  await control(page, "Add missing record").press("Enter");
  const editor = page.getByLabel("Record text");
  await expect(editor).toBeFocused();
  await expect(page.getByRole("dialog")).toContainText(/exam cell/i);
  await editor.fill("Exam cell record, Asha: no active backlogs.");
  await control(page, "Run again").press("Enter");
  await expect(verdict).toHaveText("Eligible");
  await expect(verdict).toBeFocused();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});
test("ineligible review identifies the corrected grade and offers a reversible threshold trial", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Official correction/ }).click();
  const verdict = page.getByTestId("verdict");
  await expect(verdict).toHaveText("Ineligible");
  const summary = page.getByLabel("Decision summary");
  await expect(summary).toContainText(/corrected CGPA.*7.3.*minimum.*7.5/i);
  await summary.getByRole("button", { name: /Try threshold/ }).click();
  await expect(page.getByLabel("Record text")).toHaveValue(/7.5/);
  await control(page, "Run again").click();
  await expect(verdict).toHaveText("Eligible");
  await control(page, "Reset").click();
  await expect(verdict).toHaveText("Ineligible");
});
test("conflicting records lead to an explicit correction prompt without a guessed value", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: /Conflicting grades/ })
    .first()
    .click();
  await expect(page.getByTestId("verdict")).toHaveText(
    "Insufficient information",
  );
  await control(page, "Add correction").click();
  await expect(page.getByRole("dialog")).toContainText(/T1.*T2/);
  await expect(page.getByLabel("Record text")).toBeEmpty();
  await page.keyboard.press("Escape");
  await expect(control(page, "Add correction")).toBeFocused();
});

test("primary action follows the decisive missing record even with another conflicting field", async ({
  page,
}) => {
  await page.goto("/");
  await control(page, "New review").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Paste JSON" })
    .click();
  await page.getByLabel("Case JSON").fill(
    JSON.stringify({
      case_id: "TWO-GAPS",
      question: "Does Dev qualify for the Lumen drive?",
      documents: [
        {
          id: "P1",
          text: "Lumen drive policy (final): CGPA of at least 7.0 and zero active backlogs.",
        },
        { id: "T1", text: "Official transcript, Dev: CGPA 7.4." },
        { id: "T2", text: "Official transcript, Dev: CGPA 6.8." },
      ],
    }),
  );
  await control(page, "Evaluate case").click();
  await expect(page.getByLabel("Decision summary")).toContainText(/backlogs/i);
  await expect(control(page, "Add missing record")).toBeVisible({
    timeout: 1500,
  });
  await control(page, "Add missing record").click();
  await expect(page.getByRole("dialog")).toContainText(/exam cell/i);
});
