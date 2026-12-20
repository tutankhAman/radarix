import { expect, test } from "vitest";
import { checkAssets } from "../../scripts/check-assets";

test("rejects HTML referencing an unavailable or stale script", async () => {
  const files = new Map([
    ["/", "html"],
    ["/assets/entry.js", "current"],
  ]);
  for (const response of [
    new Response(null, { status: 404 }),
    new Response("old"),
  ]) {
    await expect(
      checkAssets(files, async (path) =>
        path === "/" ? new Response("html") : response,
      ),
    ).rejects.toThrow("/assets/entry.js");
  }
  await expect(
    checkAssets(files, async (path) => new Response(files.get(path))),
  ).resolves.toBeUndefined();
});
