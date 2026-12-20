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
  await expect(
    page.getByRole("button", { name: "Run radar", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Operator token")).toHaveCount(0);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("History").click();
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "See what qualifies for your class" }),
  ).toBeVisible();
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
test("an interrupted stream offers a read-only lookup without starting another run", async ({
  page,
}) => {
  const runId = crypto.randomUUID();
  let writes = 0,
    requestId = "";
  await page.route("**/api/runs", (route) => {
    writes++;
    requestId = route.request().postDataJSON().requestId;
    return route.fulfill({
      contentType: "application/x-ndjson",
      body: `${JSON.stringify({ kind: "started", requestId, runId })}\n`,
    });
  });
  await page.route(`**/api/runs/${runId}`, async (route) => {
    const { result } = await evaluateCase("morning-five");
    return route.fulfill({
      json: { result: { ...result, requestId, runId, archiveStatus: "saved" } },
    });
  });
  await page.goto("/archive");
  await page.getByRole("button", { name: "Run radar" }).click();
  await page.getByRole("button", { name: "Check saved result" }).click();
  await expect(page.getByText("Saved run", { exact: true })).toBeVisible();
  expect(writes).toBe(1);
});
