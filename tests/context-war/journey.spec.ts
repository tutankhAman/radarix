import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const question = "Does Asha qualify for the Nexa drive?";
const policy = "Nexa drive policy (final): CGPA of at least 7.0.";
const transcript = "Official transcript, Asha: CGPA 7.2.";
const file = (name: string, text: string) => ({
  name,
  mimeType: "text/plain",
  buffer: Buffer.from(text),
});
test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("preview an edited JSON batch, keep it through reload and delete only the intended review", async ({
  page,
}) => {
  await page.getByRole("button", { name: /Draft vs. final policy/ }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Eligible");
  await page
    .getByRole("main")
    .getByRole("button", { name: "Paste JSON" })
    .click();
  const editor = page.getByLabel("Case JSON");
  const input = JSON.parse(await editor.inputValue());
  const a = { ...input, case_id: "BATCH-A" };
  const b = { ...input, case_id: "BATCH-B" };
  await editor.fill(JSON.stringify([a, b]));
  await button(page, "Preview").click();
  await page.getByLabel("Preview case").selectOption("1");
  await page.getByLabel("Record text 3").fill(transcript.replace("7.2", "6.8"));
  await button(page, "Evaluate 2 cases").click();
  const first = page.getByRole("button", { name: /BATCH-A.*5 records/ });
  const second = page.getByRole("button", { name: /BATCH-B.*5 records/ });
  await expect(first).toContainText("Eligible");
  await expect(second).toContainText("Ineligible");
  await page.reload();
  await expect(first).toBeVisible();
  await second.click();
  await expect(page.getByTestId("verdict")).toHaveText("Ineligible");
  await page.goBack();
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Delete BATCH-B").click();
  await expect(second).toHaveCount(0);
  await page.reload();
  await expect(first).toBeVisible();
  await expect(second).toHaveCount(0);
});

test("recover from malformed upload, combine Markdown and TXT, then open an exported review and shared case", async ({
  page,
}) => {
  await button(page, "New review").click();
  const files = page.getByLabel("Review files");
  await files.setInputFiles(file("malformed.json", "{"));
  await expect(page.getByRole("alert")).toContainText("malformed.json");
  await files.setInputFiles([
    file(
      "policy.md",
      `[P1] ${policy}\n[P2] Nexa drive policy (draft): CGPA of at least 8.0.`,
    ),
    file("T1.txt", transcript),
  ]);
  await page.getByLabel("Case ID", { exact: true }).fill("FILE-01");
  await page.getByLabel("Question", { exact: true }).fill(question);
  await expect(page.getByLabel("Record ID 3")).toHaveValue("T1");
  await button(page, "Evaluate case").click();
  await expect(page.getByTestId("verdict")).toHaveText("Eligible");
  const downloaded = page.waitForEvent("download");
  await button(page, "Export report").click();
  const report = await downloaded;
  expect(report.suggestedFilename()).toContain("FILE-01");
  const text = await readFile(await report.path(), "utf8");
  expect(text).toContain(`[T1] ${transcript}`);
  expect(text).toContain(`[P1] ${policy}`);
  expect(text).not.toContain("[P2]");
  await button(page, "Share").click();
  const url = await page.getByLabel("Case link").inputValue();
  const recipient = await page.context().newPage();
  await recipient.goto(url);
  const imported = JSON.parse(
    await recipient.getByLabel("Case JSON").inputValue(),
  );
  expect(imported.case_id).toBe("FILE-01");
  expect(imported.documents).toHaveLength(3);
  await button(recipient, "Evaluate case").click();
  await expect(recipient.getByTestId("verdict")).toHaveText("Eligible");
});

test("manual entry blocks duplicate sources and accepts a corrected ID on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await button(page, "New review").click();
  await button(page, "Manual").click();
  await page.getByLabel("Question", { exact: true }).fill(question);
  await page.getByLabel("Record text 1").fill(policy);
  await page.getByRole("button", { name: /Add record/ }).click();
  await page.getByLabel("Record ID 2").fill("D1");
  await page.getByLabel("Record text 2").fill(transcript);
  await button(page, "Evaluate case").click();
  await expect(page.getByRole("alert")).toContainText("Duplicate record ID");
  await page.getByLabel("Record ID 2").fill("S2");
  await button(page, "Evaluate case").click();
  await expect(page.getByTestId("verdict")).toHaveText("Eligible");
  await expect(
    page.getByRole("button", { name: /^S2 Official transcript/ }),
  ).toBeVisible();
});

test("trace a correction in the evidence map, simulate a change and restore the original", async ({
  page,
}) => {
  await page.getByRole("button", { name: /Official correction/ }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Ineligible");
  await button(page, "Evidence").click();
  const nodes = page.getByRole("button", { name: /^View record / });
  await expect(nodes).toHaveCount(30);
  await button(page, "Minimal proof").click();
  await expect(nodes).toHaveCount(2);
  await page.getByRole("button", { name: /^View record T2 / }).click();
  await expect(page.getByRole("dialog")).toContainText("7.3");
  await button(page, "Edit record").click();
  const text = page.getByLabel("Record text");
  await text.fill((await text.inputValue()).replace("7.3", "7.9"));
  await button(page, "Run again").click();
  await expect(page.getByTestId("verdict")).toHaveText("Eligible");
  await button(page, "Scenario lab").click();
  await button(page, "Reverse order").click();
  await expect(
    page.getByRole("heading", { name: "Reversed record order" }),
  ).toBeVisible();
  await expect(page.getByTestId("verdict")).toHaveText("Eligible");
  await button(page, "Reset").click();
  await expect(page.getByTestId("verdict")).toHaveText("Ineligible");
  await page.getByRole("button", { name: /1\. Edited T2/ }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Eligible");
});

test("run live evaluation and open a scored case for inspection", async ({
  page,
}) => {
  test.setTimeout(90000);
  await button(page, "Evaluation").click();
  await button(page, "Run evaluation").click();
  await expect(button(page, "Run next sample")).toBeVisible({ timeout: 75000 });
  await expect(
    page.getByText("Invalid responses").locator("..").locator("dd"),
  ).toHaveText("0");
  await expect(
    page.getByText("Stable on reversal").locator("..").locator("dd"),
  ).toContainText(/18\s*\/\s*18/);
  await page.locator("summary").first().click();
  await expect(page.getByText(/^Received /).first()).toBeVisible();
  await button(page, "Open case").first().click();
  await expect(page.getByTestId("verdict")).toBeVisible();
  await expect(page.getByText(/30 reviewed/)).toBeVisible();
});
