import { afterEach, expect, test, vi } from "vitest";
import { request } from "../../src/discovery/ui/client";

afterEach(() => vi.unstubAllGlobals());
function run(response: Response) {
  vi.stubGlobal("sessionStorage", { getItem: () => crypto.randomUUID() });
  vi.stubGlobal("fetch", async () => response);
  return request(
    {
      kind: "discover",
      query: {
        requestId: crypto.randomUUID(),
        profileId: "class-2027",
        scope: "india",
      },
    },
    "token",
    new AbortController().signal,
  );
}
test("keep transport failures recoverable after headers arrive", async () => {
  const error = new TypeError("interrupted");
  await expect(
    run(
      new Response(
        new ReadableStream({
          start(controller) {
            controller.error(error);
          },
        }),
      ),
    ),
  ).rejects.toBe(error);
});
test("invalid JSON remains a validation error", async () => {
  await expect(run(new Response("{"))).rejects.toMatchObject({ status: 422 });
});
