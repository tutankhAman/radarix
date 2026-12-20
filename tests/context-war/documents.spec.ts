import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const fixture = (name: string) =>
  fileURLToPath(new URL(`./documents/${name}`, import.meta.url));
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New review", exact: true }).click();
});

test("combine a text PDF and a Word transcript in one review", async ({
  page,
}) => {
  await page
    .getByLabel("Review files")
    .setInputFiles([fixture("policy.pdf"), fixture("transcript.docx")]);
  await expect(page.getByLabel("Record ID 1")).toHaveValue("P1");
  await expect(page.getByLabel("Record text 1")).toHaveValue(
    "Nexa drive policy (final): CGPA of at least 7.0.",
  );
  await expect(page.getByLabel("Record ID 2")).toHaveValue("T1");
  await expect(page.getByLabel("Record text 2")).toHaveValue(
    "Official transcript, Asha: CGPA 7.2.",
  );
  await page.getByLabel("Case ID", { exact: true }).fill("DOC-01");
  await page
    .getByLabel("Question", { exact: true })
    .fill("Does Asha qualify for the Nexa drive?");
  // Hold only the review request to observe progress even on a fast local Worker.
  let release: (() => void) | undefined;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/context-war?explain=1", async (route) => {
    await promise;
    await route.continue();
  });
  const progress = page.getByRole("heading", {
    name: "Preparing your review",
    exact: true,
  });
  try {
    await page
      .getByRole("button", { name: "Evaluate case", exact: true })
      .click();
    await expect(progress).toBeVisible();
    await expect(progress).toBeInViewport();
  } finally {
    release?.();
  }
  await expect(page.getByTestId("verdict")).toHaveText("Eligible");
  await expect(progress).toBeHidden();
  await expect(
    page.getByRole("button", { name: /^P1 Nexa drive policy/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^T1 Official transcript/ }),
  ).toBeVisible();
});
test("recognize an image-only PDF and let the reviewer retry with readable text", async ({
  page,
}) => {
  const files = page.getByLabel("Review files");
  await files.setInputFiles(fixture("scan.pdf"));
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("scan.pdf");
  await expect(alert).toContainText(/scanned|image|ocr|text/i);
  await files.setInputFiles(fixture("policy.pdf"));
  await expect(page.getByLabel("Record ID 1")).toHaveValue("P1");
  await expect(alert).toHaveCount(0);
});
