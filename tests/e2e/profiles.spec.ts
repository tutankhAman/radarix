import { expect, test } from "@playwright/test";
import { blank } from "../../src/onboarding/profile";

test("discovery restores a 2031 design profile without starting a search", async ({
  page,
}) => {
  let searches = 0;
  await page.route("**/api/profile", (route) =>
    route.fulfill({
      json: {
        id: "student",
        username: "student",
        saved: {
          profile: {
            ...blank,
            year: "2031",
            field: "Design",
            skills: ["Figma"],
          },
          revision: crypto.randomUUID(),
        },
      },
    }),
  );
  await page.route("**/api/discovery/**", (route) => {
    searches++;
    return route.abort();
  });
  await page.goto("/discover");
  await expect(page.getByLabel("Graduation year")).toHaveValue("class-2031");
  expect(searches).toBe(0);
});

test("student entry requires credentials while judge and sample bypass login", async ({
  page,
}) => {
  const auth: string[] = [];
  await page.route("**/api/auth/*", (r) => {
    auth.push(r.request().url());
    return r.fulfill({ status: 401 });
  });
  await page.route("**/api/runs**", (r) => r.fulfill({ status: 503 }));
  await page.goto("/");
  await page.getByRole("button", { name: "Set up my radar" }).click();
  await expect(
    page.getByRole("heading", { name: "Create your account" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Use sample profile" }).click();
  await expect(page.getByRole("heading", { name: /Mira/ })).toBeVisible();
  await page.route("**/api/profile", (r) => {
    auth.push("unexpected profile");
    return r.abort();
  });
  await page.getByRole("link", { name: "Live discovery" }).click();
  await expect(page.getByText(/Sample profile · Class of 2027/)).toBeVisible();
  await page.goto("/judge");
  await expect(page.locator("h1")).toBeVisible();
  expect(auth).toEqual([]);
});

test("registration opens onboarding immediately and logout returns to the guest welcome", async ({
  page,
}) => {
  let signed = false;
  await page.route("**/api/profile", (r) =>
    r.fulfill({
      contentType: "application/json",
      body: JSON.stringify(
        signed ? { id: "one", username: "robin", saved: null } : null,
      ),
    }),
  );
  await page.route("**/api/auth/*", (r) => {
    signed = r.request().url().endsWith("/register");
    return r.fulfill({ status: 200 });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Set up my radar" }).click();
  await page.getByLabel(/^Username/).fill("robin");
  const password = page.getByLabel(/^Password/);
  await expect(password).toHaveAccessibleDescription("At least 12 characters.");
  await password.fill(crypto.randomUUID().slice(0, 12));
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("First name")).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: /Sign out/ }).click();
  await expect(
    page.getByRole("button", { name: "Log in", exact: true }),
  ).toBeVisible();
});

test("Radarix identifies personal, live, archive and guest judge screens", async ({
  page,
}) => {
  for (const path of ["/", "/discover", "/archive", "/judge"]) {
    await page.goto(path);
    await expect(page).toHaveTitle(/^Radarix · /);
    if (path === "/")
      await expect(page.getByRole("img", { name: "Radarix" })).toBeVisible();
    else await expect(page.getByText("Radarix", { exact: true })).toBeVisible();
  }
});

test("logging in from the sample opens the account instead of the sample", async ({
  page,
}) => {
  let signed = false;
  await page.route("**/api/profile", (r) =>
    r.fulfill({
      body: JSON.stringify(
        signed ? { id: "one", username: "robin", saved: null } : null,
      ),
      contentType: "application/json",
    }),
  );
  await page.route("**/api/auth/login", (r) => {
    signed = true;
    return r.fulfill({ status: 200 });
  });
  await page.route("**/api/runs**", (r) => r.fulfill({ status: 503 }));
  await page.goto("/");
  await page.getByRole("button", { name: "Use sample profile" }).click();
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByRole("button", { name: "Log in" }).click();
  await page.getByLabel("Username").fill("robin");
  await page.getByLabel("Password").fill(crypto.randomUUID());
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByLabel("First name")).toHaveValue("");
});

test("a returning student can dismiss reset with Back and restore filters before running", async ({
  page,
}) => {
  const revision = crypto.randomUUID();
  await page.route("**/api/profile", (route) =>
    route.fulfill({
      json: {
        id: "student",
        username: "student",
        saved: { profile: { ...blank, year: "2031" }, revision },
      },
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Profile", exact: true }).click();
  await page.getByRole("button", { name: "Reset profile" }).click();
  await expect(
    page.getByRole("button", { name: "Forget profile" }),
  ).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Forget profile" }),
  ).toHaveCount(0);
  await page.getByLabel("Search opportunities").fill("intern");
  await page.getByRole("link", { name: "Live discovery" }).click();
  await page.getByRole("link", { name: "Synthetic discovery" }).click();
  await expect(page.getByLabel("Search opportunities")).toHaveValue("intern");
});
