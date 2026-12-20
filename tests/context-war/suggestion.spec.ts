import { expect, test } from "@playwright/test";

const question = "Does Asha qualify for the Nexa drive?";
const files = [
  {
    name: "P.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Nexa final policy: minimum CGPA 7.0."),
  },
  {
    name: "T.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Official transcript, Asha: CGPA 7.2."),
  },
];
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New review", exact: true }).click();
});
test("the AI suggestion is a placeholder until Tab accepts it", async ({
  page,
}) => {
  let seen = false;
  await page.route("**/api/suggest-question", (route) => {
    seen =
      route.request().postDataJSON().documents[0].text ===
      files[0]?.buffer.toString();
    return route.fulfill({ json: { question } });
  });
  await page.getByLabel("Review files").setInputFiles(files);
  const field = page.getByLabel("Question", { exact: true });
  await expect(field).toHaveValue("");
  await expect(field).toHaveAttribute("placeholder", question);
  await expect.poll(() => seen).toBe(true);
  await expect(field).toHaveAttribute("data-origin", "meta");
  const ai = page.getByText("AI suggestion", { exact: true });
  await expect(ai).toBeVisible();
  const box = await field.boundingBox();
  const shortcut = await page.locator(".ri-key").boundingBox();
  if (!box || !shortcut) throw Error("Missing question or shortcut");
  expect(shortcut.y - box.y - box.height).toBeGreaterThanOrEqual(0);
  expect(shortcut.y - box.y - box.height).toBeLessThan(20);
  await expect(field).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(field).toHaveValue(question);
  await expect(ai).toBeHidden();
  await expect(field).not.toHaveAttribute("placeholder", question);
});
test("typing immediately replaces the suggestion and ignores a late response", async ({
  page,
}) => {
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/suggest-question", async (route) => {
    await hold;
    await route.fulfill({ json: { question } });
  });
  const sent = page.waitForRequest("**/api/suggest-question");
  await page.getByLabel("Review files").setInputFiles(files);
  const field = page.getByLabel("Question", { exact: true });
  await sent;
  await expect(page.getByText("AI suggestion", { exact: true })).toBeHidden();
  await field.pressSequentially("Is Asha eligible for Nexa?");
  release();
  await field.blur();
  await expect(field).toHaveValue("Is Asha eligible for Nexa?");
  await page.getByRole("button", { name: "Evaluate case" }).click();
  await expect(
    page.getByRole("heading", { name: "Is Asha eligible for Nexa?" }),
  ).toBeVisible();
});

test("tap to accept and retain the model attribution with the saved review", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.route("**/api/suggest-question", (route) =>
    route.fulfill({ json: { question } }),
  );
  await page.getByLabel("Review files").setInputFiles(files);
  const field = page.getByLabel("Question", { exact: true });
  await expect(field).toHaveAttribute("data-origin", "meta");
  await page.getByRole("button", { name: "Accept suggested question" }).click();
  await expect(field).toHaveValue(question);
  await page.getByRole("button", { name: "Evaluate case" }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Eligible");
  await page.reload();
  await expect(
    page.getByText(/Meta Muse Ember 1.1 drafted the question/),
  ).toBeVisible();
});
