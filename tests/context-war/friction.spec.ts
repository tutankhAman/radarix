import { expect, test } from "@playwright/test";

const file = (name: string, text: string) => ({
  name,
  mimeType: "text/plain",
  buffer: Buffer.from(text),
});
const drive = file("Rule.txt", "Nexa drive policy (final): minimum CGPA 7.0.");
const record = file("Grade.txt", "Official transcript, Asha: CGPA 7.2.");
const question = "Does Asha qualify for the Nexa drive?";
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New review", exact: true }).click();
});
test("upload to verdict without typing, then return to personal workspace", async ({
  page,
}) => {
  await page.getByLabel("Review files").setInputFiles([drive, record]);
  await expect(page.getByLabel("Question", { exact: true })).toHaveAttribute(
    "placeholder",
    question,
  );
  await expect(page.getByLabel("Case ID", { exact: true })).not.toHaveValue(
    "CW-NEW",
  );
  await page.getByRole("button", { name: "Evaluate case" }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Eligible");
  await page.getByRole("button", { name: "My workspace", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Placement reviews" }),
  ).toBeVisible();
  await expect(page.getByText("Asha · Nexa")).toBeVisible();
  const returning = await page.context().newPage();
  await returning.goto("/");
  await expect(
    returning.getByRole("heading", { name: "Placement reviews" }),
  ).toBeVisible();
  await expect(returning.getByText("Asha · Nexa")).toBeVisible();
});
test("add the other half of a packet and preserve a deliberate question", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 780 });
  await page.getByLabel("Review files").setInputFiles(drive);
  const field = page.getByLabel("Question", { exact: true });
  await expect(field).toHaveValue("");
  await page.getByLabel("Additional files").setInputFiles(record);
  await expect(field).toHaveAttribute("placeholder", question);
  await field.fill("Is Asha eligible for Nexa?");
  await page
    .getByLabel("Record text 2")
    .fill("Official transcript, Asha: CGPA 6.2.");
  await expect(field).toHaveValue("Is Asha eligible for Nexa?");
  await page.getByRole("button", { name: "Evaluate case" }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Ineligible");
});
test("ambiguous students need a choice and never silently select a person", async ({
  page,
}) => {
  await page
    .getByLabel("Review files")
    .setInputFiles([
      drive,
      record,
      file("R.txt", "Official transcript, Mira: CGPA 6.2."),
    ]);
  const field = page.getByLabel("Question", { exact: true });
  await expect(field).toHaveValue("");
  await page.getByRole("button", { name: "Mira", exact: true }).click();
  await expect(field).toHaveAttribute(
    "placeholder",
    "Does Mira qualify for the Nexa drive?",
  );
  await page.getByRole("button", { name: "Evaluate case" }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Ineligible");
});
test("a missing question routes to the correct case and field without losing edits", async ({
  page,
}) => {
  const packets = ["FIRST", "SECOND"].map((case_id) => ({
    case_id,
    question,
    documents: [{ id: "P", text: "Nexa final policy: minimum CGPA 7.0." }],
  }));
  await page
    .getByLabel("Review files")
    .setInputFiles(file("pair.json", JSON.stringify(packets)));
  const select = page.getByLabel("Preview case");
  await select.selectOption("1");
  const input = page.getByLabel("Question", { exact: true });
  await input.fill("");
  await select.selectOption("0");
  await page.getByRole("button", { name: "Evaluate 2 cases" }).click();
  await expect(select).toHaveValue("1");
  await expect(input).toBeFocused();
  await input.fill(question);
  await page.getByRole("button", { name: "Evaluate 2 cases" }).click();
  await expect(
    page.getByRole("heading", { name: "Batch results" }),
  ).toBeVisible();
});
for (const [name, verdict] of [
  ["Nila Menon", "Eligible"],
  ["Kabir Das", "Ineligible"],
  ["Leela Sen", "Insufficient information"],
] as const)
  test(`try the bundled PDF and DOCX for ${name}`, async ({ page }) => {
    await page
      .getByRole("button", { name: new RegExp(`${name}.*${verdict}`) })
      .click();
    await expect(page.getByLabel("Question", { exact: true })).toHaveAttribute(
      "placeholder",
      `Does ${name} qualify for the Meridian Analytics drive?`,
    );
    await expect(page.locator(".ri-doc")).toHaveCount(30);
    await page.getByRole("button", { name: "Evaluate case" }).click();
    await expect(page.getByTestId("verdict")).toHaveText(verdict);
  });

test("supply a missing file from a decision and keep the original review", async ({
  page,
}) => {
  await page
    .getByLabel("Review files")
    .setInputFiles([
      file(
        "D1.txt",
        "Nexa drive policy (final): minimum CGPA 7.0 and zero active backlogs.",
      ),
      record,
    ]);
  await page.getByRole("button", { name: "Evaluate case" }).click();
  await expect(page.getByTestId("verdict")).toHaveText(
    "Insufficient information",
  );
  await page.getByRole("button", { name: "Add missing record" }).click();
  await page
    .getByLabel("Upload supporting files")
    .setInputFiles(
      file("Exam.txt", "Exam cell record, Asha: no active backlogs."),
    );
  await expect(page.getByLabel("Record ID 3")).toHaveValue("Exam");
  await page.getByRole("button", { name: "Evaluate case" }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Eligible");
  await page.goBack();
  await expect(page.getByTestId("verdict")).toHaveText(
    "Insufficient information",
  );
});

test("one click opens eight complete sample cases for evaluation", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Try 8 cases" }).click();
  await expect(page.getByLabel("Preview case").locator("option")).toHaveCount(
    8,
  );
  await page.getByRole("button", { name: "Evaluate 8 cases" }).click();
  await expect(
    page.getByRole("heading", { name: "Batch results" }),
  ).toBeVisible({ timeout: 30000 });
  await expect(page.locator(".queue-row")).toHaveCount(8);
  await expect(
    page.locator(".queue-row .outcome").filter({ hasText: /^Eligible$/ }),
  ).toHaveCount(3);
  await expect(
    page.locator(".queue-row .outcome").filter({ hasText: /^Ineligible$/ }),
  ).toHaveCount(3);
});
