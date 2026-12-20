import { expect, test } from "@playwright/test";
import { blank } from "../../src/onboarding/profile";

test("discovery restores a 2031 design profile without starting a search", async ({
  page,
}) => {
  let searches = 0;
  await page.route("**/api/profile", (route) =>
    route.fulfill({
      json: {
        profile: { ...blank, year: "2031", field: "Design", skills: ["Figma"] },
        revision: crypto.randomUUID(),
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
