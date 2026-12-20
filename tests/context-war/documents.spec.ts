import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const fixture = (name: string) =>
  fileURLToPath(
    new URL(`../../src/context-war/samples/${name}`, import.meta.url),
  );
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
test("recover from an unreadable scan without losing the file picker", async ({
  page,
}) => {
  await page.route("**/api/read-image", (route) =>
    route.fulfill({ status: 422, json: { error: "No clear text found." } }),
  );
  const files = page.getByLabel("Review files");
  await files.setInputFiles(fixture("scan.pdf"));
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("scan.pdf");
  await expect(alert).toContainText(/scanned|image|ocr|text/i);
  await files.setInputFiles(fixture("policy.pdf"));
  await expect(page.getByLabel("Record ID 1")).toHaveValue("P1");
  await expect(alert).toHaveCount(0);
});

test("cancel a review and retry without losing the original input", async ({
  page,
}) => {
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Paste JSON" })
    .click();
  const json = JSON.stringify({
    case_id: "CANCEL",
    question: "Does Asha qualify for Nexa?",
    documents: [
      { id: "P", text: "Nexa final policy: minimum CGPA 7." },
      { id: "T", text: "Official transcript, Asha: CGPA 8." },
    ],
  });
  await page.getByLabel("Case JSON").fill(json);
  const run = page.getByRole("button", { name: "Evaluate case", exact: true });
  await run.click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByLabel("Case JSON")).toHaveValue(json);
  await run.click();
  await expect(page.getByTestId("verdict")).toHaveText("Eligible");
});

test("read a scanned PDF and a standalone photo, leaving digital text on the device", async ({
  page,
}) => {
  let calls = 0;
  await page.route("**/api/read-image", (route) => {
    const image = route.request().postDataJSON().image;
    expect(image).toMatch(/^data:image\/jpeg;base64,/);
    calls++;
    return route.fulfill({
      json: {
        text:
          calls === 1
            ? "[P1] Nexa drive policy (final): CGPA of at least 7.0."
            : "[E1] Exam cell record, Asha: no active backlogs.",
      },
    });
  });
  await page.getByLabel("Review files").setInputFiles([
    ...["scan.pdf", "transcript.docx"].map((name) => ({
      name,
      mimeType: "application/octet-stream",
      buffer: readFileSync(fixture(name)),
    })),
    {
      name: "photo.png",
      mimeType: "image/png",
      buffer: await page.screenshot(),
    },
  ]);
  await expect(page.getByLabel("Record ID 3")).toHaveValue("E1");
  await expect(page.getByLabel("Record ID 1")).toHaveValue("P1");
  await expect(page.getByLabel("Question", { exact: true })).toHaveAttribute(
    "placeholder",
    "Does Asha qualify for the Nexa drive?",
  );
  expect(calls).toBe(2);
});

test("a large case can finish without a judge request or the former case limit", async ({
  page,
}) => {
  let requests = 0;
  await page.route("**/api/context-war?explain=1", (route) => {
    requests++;
    return route.abort();
  });
  const large = {
    case_id: "BIG",
    question: "Does Asha qualify for the Nexa drive?",
    documents: [
      { id: "P", text: "Nexa drive policy (final): minimum CGPA 7.0." },
      { id: "G", text: "Official transcript, Asha: CGPA 7.2." },
      ...Array.from({ length: 104 }, (_, i) => ({
        id: `Extra${i}`,
        text: `Campus newsletter: ${"Other events. ".repeat(390)}`,
      })),
    ],
  };
  await page.getByLabel("Review files").setInputFiles({
    name: "large.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(large)),
  });
  await page
    .getByRole("button", { name: "Evaluate case", exact: true })
    .click();
  await expect(page.getByTestId("verdict")).toHaveText("Eligible", {
    timeout: 12000,
  });
  expect(requests).toBe(0);
});
