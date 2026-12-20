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
