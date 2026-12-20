import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { evaluateCase } from "../../scripts/decision-run";

test.beforeEach(async ({ page }) => {
  let current: unknown = null;
  await page.route("**/api/profile", (route) => {
    const r = route.request();
    if (r.method() === "PUT")
      current = {
        profile: r.postDataJSON().profile,
        revision: crypto.randomUUID(),
      };
    if (r.method() === "DELETE") current = null;
    return route.fulfill({
      contentType: "application/json",
      body: JSON.stringify(
        r.method() === "GET"
          ? { id: "student", username: "student", saved: current }
          : current,
      ),
    });
  });
});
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
  await page.route("**/api/runs**", (route) => {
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
    page.getByRole("link", { name: "Skip setup for judges" }),
  ).toHaveAttribute("href", "/judge");
  await button(page, "Edit profile").click();
  await page.getByLabel("First name").fill("Draft");
  await button(page, "Log in").click();
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
  await button(page, "Back").click();
  await expect(page.getByLabel("First name")).toHaveValue("Draft");
  await button(page, "Back").click();
  await button(page, "Exit sample").click();
  await expect(button(page, "Set up my radar")).toBeVisible();
  await page.reload();
  await expect(button(page, "Set up my radar")).toBeVisible();
  expect(calls).toBe(1);
});
test("a personal setup survives a failed run, rare preferences, edits and reload", async ({
  page,
}) => {
  let calls = 0;
  await page.route("**/api/runs**", (route) => {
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

test("server profile survives blocked local storage without repeating a campus request ID on reload", async ({
  page,
}) => {
  const sent: string[] = [];
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("Disabled storage");
      },
    });
  });
  await page.route("**/api/runs**", (route) => {
    const req = route.request().postDataJSON();
    sent.push(req.requestId);
    return route.fulfill({
      contentType: "application/x-ndjson",
      body: `${JSON.stringify({
        kind: "started",
        runId: crypto.randomUUID(),
        requestId: req.requestId,
      })}\n`,
    });
  });
  await page.goto("/");
  await button(page, "Set up my radar").click();
  await button(page, "Continue").click();
  await button(page, "Continue").click();
  await button(page, "Launch my radar").click();
  await expect(page.getByRole("alert")).toContainText("Storage is unavailable");
  await expect(page.getByText(/72 practice opportunities/)).toBeVisible();
  await button(page, "Retry campus run").click();
  await expect(button(page, "Retry campus run")).toBeVisible();
  expect(sent).toHaveLength(2);
  expect(sent[0]).toBe(sent[1]);
  await page.reload();
  await expect(button(page, "Edit profile")).toBeVisible();
  expect(sent).toHaveLength(2);
});
test("keyboard entry and back navigation preserve the draft and launch once", async ({
  page,
}) => {
  let calls = 0;
  await page.route("**/api/runs**", (route) => {
    calls++;
    return route.fulfill({ status: 429 });
  });
  await page.goto("/");
  await button(page, "Set up my radar").press("Enter");
  await page.getByLabel("First name").fill("Alex");
  await button(page, "Continue").press("Enter");
  await button(page, "Data science").press("Space");
  await button(page, "Back").press("Enter");
  await expect(page.getByLabel("First name")).toHaveValue("Alex");
  await button(page, "Continue").press("Enter");
  await expect(button(page, "Data science")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByLabel("Add a skill").fill("Maps");
  await button(page, "Continue").click();
  await expect(page.getByText("Maps", { exact: true })).toBeVisible();
  await button(page, "Launch my radar").press("Enter");
  await expect(page.getByRole("heading", { name: /Alex/ })).toBeVisible();
  expect(calls).toBe(1);
});
test("interrupted run retries reuse the same ID after a reload and the sample cannot overwrite personal settings", async ({
  page,
}) => {
  const sent: string[] = [];
  await page.route("**/api/runs**", (route) => {
    sent.push(route.request().postDataJSON().requestId);
    return route.fulfill({ contentType: "application/x-ndjson", body: "" });
  });
  await page.goto("/");
  await button(page, "Set up my radar").click();
  await page.getByLabel("First name").fill("Robin");
  await button(page, "Continue").click();
  await page.getByLabel("Add a skill").fill("W".repeat(36));
  await button(page, "Add").click();
  await accessible(page);
  await button(page, "Continue").click();
  await button(page, "Launch my radar").click();
  await expect(button(page, "Retry campus run")).toBeVisible();
  await page.reload();
  await button(page, "Retry campus run").click();
  await expect(button(page, "Retry campus run")).toBeVisible();
  expect(sent[0]).toBe(sent[1]);
  await button(page, "Use sample profile").click();
  await expect(page.getByRole("heading", { name: /Mira/ })).toBeVisible();
  expect(sent[2]).not.toBe(sent[0]);
  await page.reload();
  await button(page, "Exit sample").click();
  await expect(page.getByRole("heading", { name: /Robin/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: /Robin/ })).toBeVisible();
  expect(sent).toHaveLength(3);
  await button(page, "Reset profile").click();
  await button(page, "Forget profile").click();
  await page.reload();
  await expect(button(page, "Set up my radar")).toBeVisible();
});

test("import needs consent and edits remove the previous campus cache", async ({
  page,
}) => {
  let saves = 0;
  page.on("request", (r) => {
    if (r.method() === "PUT") saves++;
  });
  await page.goto("/");
  await page.evaluate(() =>
    localStorage.setItem(
      "sprout.personal.v1",
      JSON.stringify({
        profile: {
          year: "2028",
          name: "Robin",
          city: "Pune",
          field: "Design",
          skills: ["Figma"],
          modes: [],
          roles: [],
          kinds: [],
        },
        ids: ["A-108"],
        status: "complete",
        sample: false,
      }),
    ),
  );
  await page.reload();
  await button(page, "Set up my radar").click();
  await expect(page.getByLabel("First name")).toHaveValue("");
  await button(page, "Review local profile").click();
  await expect(page.getByLabel("First name")).toHaveValue("Robin");
  expect(saves).toBe(0);
  await button(page, "Continue").click();
  await button(page, "Continue").click();
  await button(page, "Save changes").click();
  await expect(page.getByText(/1 campus ·/)).toBeVisible();
  expect(saves).toBe(1);
  const caches = () =>
    page.evaluate(() =>
      Object.keys(localStorage).filter((k) => k.startsWith("sprout.campus.")),
    );
  const first = await caches();
  expect(first).toHaveLength(1);
  expect(
    await page.evaluate(() => localStorage.getItem("sprout.personal.v1")),
  ).toBeNull();
  await button(page, "Edit profile").click();
  await button(page, "Continue").click();
  await button(page, "Continue").click();
  await button(page, "Save changes").click();
  await expect(button(page, "Reset profile")).toBeVisible();
  expect(await caches()).toHaveLength(1);
  expect(await caches()).not.toEqual(first);
  await button(page, "Reset profile").click();
  await button(page, "Forget profile").click();
  await expect(button(page, "Set up my radar")).toBeVisible();
  expect(await caches()).toEqual([]);
});
