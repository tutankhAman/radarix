import { expect, test } from "@playwright/test";

test("shortlist overlay follows streamed checks, handles an unavailable feed and releases the page", async ({
  page,
}) => {
  await page.route("**/api/profile", (r) => r.fulfill({ json: null }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const original = window.fetch;
    window.fetch = async (input, init) => {
      if (!String(input).endsWith("/api/runs")) return original(input, init);
      const { requestId } = JSON.parse(String(init?.body));
      const runId = crypto.randomUUID();
      return new Response(
        new ReadableStream({
          start(controller) {
            function send(frame: object) {
              controller.enqueue(
                new TextEncoder().encode(
                  `${JSON.stringify({ requestId, runId, ...frame })}\n`,
                ),
              );
            }
            send({ kind: "started" });
            window.addEventListener("check", (e) =>
              send((e as CustomEvent).detail),
            );
          },
        }),
        { headers: { "Content-Type": "application/x-ndjson" } },
      );
    };
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Use sample profile" }).click();
  const dialog = page.getByRole("dialog", { name: "Preparing your shortlist" });
  await expect(dialog).toBeVisible();
  const active = dialog.locator('[aria-current="step"]');
  await expect(active).toContainText("Collecting listings");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  const send = (frame: object) =>
    page.evaluate((f) => {
      window.dispatchEvent(new CustomEvent("check", { detail: f }));
    }, frame);
  await send({ kind: "stage", stage: "Feed B", status: "exception" });
  await send({
    kind: "stage",
    stage: "Feed A",
    status: "succeeded",
    count: 28,
  });
  await expect(dialog).toContainText("28 received");
  await expect(dialog).toContainText("Unavailable");
  await expect(active).toContainText("Standardizing listings");
  await send({ kind: "stage", stage: "Normalize", status: "succeeded" });
  await send({ kind: "stage", stage: "Merge", status: "succeeded" });
  await expect(active).toContainText("Checking deadlines");
  await expect(active).toBeInViewport();
  expect(
    await dialog.evaluate(
      (e) =>
        e.scrollWidth <= e.clientWidth &&
        e.getBoundingClientRect().height === innerHeight,
    ),
  ).toBe(true);
  await send({ kind: "interrupted" });
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Retry campus run" }),
  ).toBeVisible();
});
