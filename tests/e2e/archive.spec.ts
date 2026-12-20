import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { main as assemble } from "../../workflows/nodes/output";
import { sample } from "../rubric/sample";

async function start(page: Page) {
  await page.goto("/archive");
  await expect(
    page.getByRole("button", { name: "Run radar", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Operator token")).toHaveCount(0);
  await page.getByRole("button", { name: "Run radar" }).click();
}
async function accessible(page: Page) {
  await page.evaluate(() =>
    Promise.allSettled(
      document.getAnimations().map((animation) => animation.finished),
    ).then(() => undefined),
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => [
      v.id,
      v.nodes.map((n) => [n.html, n.failureSummary]),
    ]),
  ).toEqual([]);
}

test("review a linked run, preserve evidence on conflict and reopen after refresh without running again", async ({
  page,
}, info) => {
  const original = {
    ...assemble(sample()).result,
    runId: crypto.randomUUID(),
    requestId: "",
    archiveStatus: "saved",
  };
  const held = original.reviewQueue[0];
  if (!held) throw Error("Missing review fixture");
  const corrected = {
    ...held,
    eligibility: "2027",
    action: "shortlisted",
    fitScore: 50,
    whyItFits: "Open to the class of 2027.",
    contributions: [],
    reviewStatus: "clear",
    year: 2027,
  };
  const revision = {
    ...original,
    requestId: "",
    runId: crypto.randomUUID(),
    parentRunId: original.runId,
    shortlist: [...original.shortlist, corrected],
    reviewQueue: [],
    records: original.records.map((r) =>
      r.key === corrected.key ? corrected : r,
    ),
    omissions: original.omissions.filter((r) => r.key !== corrected.key),
  };
  const evidence =
    "Organizer confirmed the class of 2027 in the application notice.";
  const calls: string[] = [];
  const sessions = new Set<string>();
  let conflict = true;
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    expect(request.headers().authorization).toBeUndefined();
    expect(request.headers()["x-sprout-access"]).toBe("demo");
    const session = request.headers()["x-sprout-session"] ?? "";
    expect(session).toMatch(/^[0-9a-f-]{36}$/);
    sessions.add(session);
    const path = new URL(request.url()).pathname;
    calls.push(request.method());
    if (request.method() === "GET") {
      expect(path).toMatch(
        new RegExp(`^/api/runs/(${original.runId}|${revision.runId})$`),
      );
      return route.fulfill({
        json: { result: path.endsWith(original.runId) ? original : revision },
      });
    }
    const body = request.postDataJSON();
    if (path === "/api/runs") {
      expect(body).toEqual({
        caseId: "morning-five",
        requestId: expect.any(String),
      });
      original.requestId = body.requestId;
      return route.fulfill({ json: { result: original } });
    }
    expect(path).toBe("/api/reviews/B%3AB-202");
    expect(body).toEqual({
      requestId: expect.any(String),
      parentRunId: original.runId,
      revision: 0,
      field: "eligibility",
      value: "2027",
      evidence,
    });
    if (conflict) {
      conflict = false;
      return route.fulfill({ status: 409, json: { error: "conflict" } });
    }
    revision.requestId = body.requestId;
    return route.fulfill({ json: { result: revision } });
  });
  await start(page);
  await expect(
    page.getByRole("heading", { name: "1 opportunity for your class" }),
  ).toBeVisible();
  await accessible(page);
  await page.screenshot({
    path: info.outputPath("briefing.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "2 sources" }).click();
  await expect(page.getByText("NS-17", { exact: true }).first()).toBeVisible();
  await accessible(page);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await accessible(page);
  await page.getByLabel("Graduation year").selectOption("2027");
  const field = page.getByLabel("Evidence reference");
  await field.fill(evidence);
  const save = page.getByRole("button", { name: "Save evidence and recheck" });
  await save.click();
  await expect(page.getByRole("alert")).toContainText("This record changed");
  await expect(field).toHaveValue(evidence);
  await save.click();
  await expect(
    page.getByRole("heading", { name: "2 opportunities for your class" }),
  ).toBeVisible();
  await expect(page.getByText(/Held → Shortlisted.*2/)).toBeVisible();
  await page.reload();
  expect(
    await page.evaluate(() => JSON.stringify(sessionStorage)),
  ).not.toContain("Bearer ");
  await page.getByRole("button", { name: "Open saved run" }).click();
  await expect(page.getByText(/Held → Shortlisted.*2/)).toBeVisible();
  await page.getByRole("button", { name: "History", exact: true }).click();
  await page.goBack();
  await expect(page.getByText(/Held → Shortlisted.*2/)).toBeVisible();
  await page.getByRole("button", { name: "Open original" }).click();
  await expect(
    page.getByRole("heading", { name: "1 opportunity for your class" }),
  ).toBeVisible();
  expect(calls.filter((m) => m === "POST")).toHaveLength(3);
  expect(calls).toContain("GET");
  expect(sessions.size).toBe(1);
});
test("retry the write only, keep the outage visible and hide the recovery token", async ({
  page,
}) => {
  const calls: string[] = [];
  const result = {
    ...assemble(sample()).result,
    runId: crypto.randomUUID(),
    requestId: "",
    caseId: "both-down",
    status: "unavailable",
    inputCount: 0,
    distinctCount: 0,
    shortlist: [],
    reviewQueue: [],
    omissions: [],
    records: [],
    digest: null,
    feedErrors: ["A", "B"].map((feed) => ({
      feed,
      kind: "transport",
      message: "Unavailable",
      retries: 1,
    })),
  };
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const body = req.postDataJSON();
    calls.push(req.method());
    if (req.method() === "POST") {
      expect(body.caseId).toBe("both-down");
      result.requestId = body.requestId;
      return route.fulfill({
        json: {
          result: { ...result, archiveStatus: "unsaved" },
          retryToken: "private-ticket",
        },
      });
    }
    expect(new URL(req.url()).pathname).toBe(
      `/api/archive/${result.requestId}`,
    );
    expect(body).toEqual({ retryToken: "private-ticket" });
    return route.fulfill({
      json: { result: { ...result, archiveStatus: "saved" } },
    });
  });
  await page.goto("/archive");
  await expect(
    page.getByRole("button", { name: "Run radar", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Operator token")).toHaveCount(0);
  await page.getByLabel("Next scenario").selectOption("both-down");
  await page.getByRole("button", { name: "Run radar" }).click();
  await expect(
    page.getByRole("heading", { name: "Neither feed responded" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "View JSON" }).click();
  await expect(page.locator("pre")).not.toContainText("private-ticket");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Retry save" }).click();
  await expect(page.getByText("Saved run", { exact: true })).toBeVisible();
  expect(calls).toEqual(["POST", "PUT"]);
});

test("ignore stale results at narrow width and never repeat a run automatically", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/archive");
  await expect(
    page.getByRole("button", { name: "Run radar", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Operator token")).toHaveCount(0);
  await accessible(page);
  await page.screenshot({
    path: info.outputPath("initial.png"),
    fullPage: true,
  });
  let requests = 0;
  await page.route("**/api/runs", (route) => {
    requests++;
    return route.fulfill({
      json: {
        result: {
          ...assemble(sample()).result,
          requestId: crypto.randomUUID(),
          runId: crypto.randomUUID(),
          archiveStatus: "saved",
        },
      },
    });
  });
  await page.getByRole("button", { name: "Run radar" }).click();
  await expect(page.getByRole("alert")).toContainText("different request");
  await expect(page.getByText("Northstar Labs")).toHaveCount(0);
  expect(requests).toBe(1);
});

test("a lost response reuses the request until a confirmed success", async ({
  page,
}) => {
  const ids: string[] = [];
  await page.route("**/api/runs", async (route) => {
    const { requestId } = route.request().postDataJSON();
    ids.push(requestId);
    if (ids.length === 1) return route.abort();
    return route.fulfill({
      json: {
        result: {
          ...assemble(sample()).result,
          runId: crypto.randomUUID(),
          requestId,
          archiveStatus: "saved",
        },
      },
    });
  });
  await start(page);
  await expect(page.getByRole("alert")).toContainText("connection");
  const run = page.getByRole("button", { name: "Run radar" });
  await run.click();
  await expect(page.getByText("Saved run", { exact: true })).toBeVisible();
  expect(ids[1]).toBe(ids[0]);
  await run.click();
  await expect.poll(() => ids.length).toBe(3);
  expect(ids[2]).not.toBe(ids[0]);
});

test("judging view keeps Morning five first and filters the 48-row campus case without reranking", async ({
  page,
}) => {
  const { evaluateCase } = await import("../../scripts/decision-run");
  const { result } = await evaluateCase("multiple-match");
  let calls = 0;
  await page.route("**/api/runs", (route) => {
    const { caseId, requestId } = route.request().postDataJSON();
    expect(caseId).toBe("multiple-match");
    calls++;
    return route.fulfill({
      json: {
        result: {
          ...result,
          requestId,
          runId: crypto.randomUUID(),
          archiveStatus: "saved",
        },
      },
    });
  });
  await page.goto("/judge");
  const choice = page.getByLabel("Next scenario");
  await expect(choice).toHaveValue("morning-five");
  await expect(page.getByRole("link", { name: "Live discovery" })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("link", { name: /Import Xpectrum/ }),
  ).toHaveAttribute("href", /^https:\/\/cloud\.xpectrum\.dev\/import\//);
  await choice.selectOption("multiple-match");
  await page.getByRole("button", { name: "Run radar" }).click();
  await expect(
    page.getByRole("heading", { name: "32 opportunities for your class" }),
  ).toBeVisible();
  const input = page.getByLabel("Search shortlist");
  await input.fill("marigold");
  await expect(page.locator("li[data-key]")).toHaveCount(1);
  await expect(page.locator("li[data-key]")).toContainText("10");
  await expect(
    page.getByRole("button", { name: "Search Relevance Intern" }),
  ).toBeVisible();
  await accessible(page);
  await input.fill("");
  await expect(page.locator("li[data-key]")).toHaveCount(32);
  expect(calls).toBe(1);
});

test("the judge scenario wins over an unrelated saved campus run", async ({
  page,
}) => {
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "sprout.demo.runs",
      JSON.stringify([
        {
          runId: crypto.randomUUID(),
          parentRunId: null,
          caseId: "multiple-match",
          profileId: "class-2027",
          count: 32,
          status: "complete",
          opened: Date.now(),
        },
      ]),
    ),
  );
  await page.goto("/judge");
  await expect(page.getByLabel("Next scenario")).toHaveValue("morning-five");
  await expect(
    page.getByRole("heading", { name: "See what qualifies for your class" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Open saved run" }),
  ).toHaveCount(0);
  await page.getByLabel("Next scenario").selectOption("multiple-match");
  await page.getByRole("button", { name: "History" }).click();
  await expect(page.getByText(/32 shortlisted/)).toBeVisible();
  await page.getByRole("button", { name: "Briefing" }).click();
  await expect(page.getByLabel("Next scenario")).toHaveValue("multiple-match");
});
