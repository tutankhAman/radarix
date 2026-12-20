import { expect, type Page, test } from "@playwright/test";
import { main as assemble } from "../../workflows/nodes/output";
import { sample } from "../rubric/sample";

async function prepare(page: Page, reducedMotion: "reduce" | "no-preference") {
  await page.emulateMedia({ reducedMotion });
  const result = {
    ...assemble(sample()).result,
    runId: crypto.randomUUID(),
    requestId: "",
    archiveStatus: "saved",
  };
  await page.route("**/api/runs**", (route) => {
    if (route.request().method() === "POST")
      result.requestId = route.request().postDataJSON().requestId;
    return route.fulfill({ json: { result } });
  });
  await page.addInitScript(() => {
    const native = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      const animation = native.call(this, frames, options);
      if (animation.id.startsWith("radar-")) {
        const key = animation.id;
        sessionStorage.setItem(
          key,
          String(Number(sessionStorage.getItem(key)) + 1),
        );
        if (key === "radar-merge") {
          animation.pause();
          animation.addEventListener("cancel", () =>
            sessionStorage.setItem("merge-canceled", "yes"),
          );
        }
      }
      return animation;
    };
  });
  await page.goto("/archive");
  await expect(
    page.getByRole("button", { name: "Run radar", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Operator token")).toHaveCount(0);
  await page.getByRole("button", { name: "Run radar" }).click();
  await expect(page.getByRole("button", { name: "2 sources" })).toBeVisible();
}
test("a new result merges once and resize cancels movement without losing evidence", async ({
  page,
}) => {
  await prepare(page, "no-preference");
  expect(await page.evaluate(() => sessionStorage.getItem("radar-merge"))).toBe(
    "1",
  );
  expect(await page.evaluate(() => sessionStorage.getItem("radar-rank"))).toBe(
    "1",
  );
  await page.setViewportSize({ width: 320, height: 660 });
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("merge-canceled")))
    .toBe("yes");
  await page.getByRole("button", { name: "2 sources" }).click();
  await expect(page.getByText("NS-17", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "History" }).click();
  await page.getByRole("button", { name: "Briefing" }).click();
  await expect(page.getByRole("button", { name: "2 sources" })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("radar-merge"))).toBe(
    "1",
  );
  await page.reload();
  await page.getByRole("button", { name: "Open saved run" }).click();
  await expect(page.getByRole("button", { name: "2 sources" })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("radar-merge"))).toBe(
    "1",
  );
});
test("reduced motion leaves the merge explanation, rank and keyboard flow intact", async ({
  page,
}) => {
  await prepare(page, "reduce");
  await expect(page.getByText("B-201", { exact: true }).first()).toBeVisible();
  const control = page.getByRole("button", { name: "2 sources" });
  await control.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(control).toBeFocused();
  expect(
    await page.evaluate(() =>
      Object.keys(sessionStorage).filter((k) => k.startsWith("radar-")),
    ),
  ).toEqual([]);
});
test("navigating away cancels the merge on unmount", async ({ page }) => {
  await prepare(page, "no-preference");
  await page.getByRole("button", { name: "History", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("merge-canceled")))
    .toBe("yes");
  await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
});
