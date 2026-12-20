import { expect, test } from "@playwright/test";
import { evaluateCase } from "../../scripts/decision-run";

test("keyboard, back and forward preserve evidence and comparison without paid calls", async ({
  page,
}) => {
  let count = 0;
  await page.route("**/api/runs", async (route) => {
    count++;
    const { caseId, requestId } = route.request().postDataJSON();
    const { result } = await evaluateCase(caseId);
    const runId = crypto.randomUUID();
    const body = [
      { kind: "started", runId, requestId },
      {
        kind: "completed",
        runId,
        requestId,
        result: { ...result, requestId, runId, archiveStatus: "saved" },
      },
    ]
      .map((f) => JSON.stringify(f))
      .join("\n");
    return route.fulfill({
      contentType: "application/x-ndjson",
      body: `${body}\n`,
    });
  });
  await page.goto("/archive");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.getByLabel("Operator token").fill("synthetic");
  await button("Run radar").press("Enter");
  const sources = button("2 sources");
  await sources.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(sources).toBeFocused();
  await page.goForward();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await button("Run comparison · 2028").click();
  await expect(page.getByText(/Now eligible/)).toBeVisible();
  await expect(page.getByText(/No longer eligible/)).toBeVisible();
  await page.goBack();
  await expect(sources).toBeVisible();
  await page.goForward();
  await expect(page.getByText(/Now eligible/)).toBeVisible();
  expect(count).toBe(2);
});
