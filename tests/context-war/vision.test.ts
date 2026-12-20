import { afterEach, expect, it, vi } from "vitest";
import { readImage } from "../../src/context-war/vision";

const tinyPNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aZkAAAAASUVORK5CYII=";
const text =
  "[P1] Nexa drive policy (final): CGPA of at least 7.0.\n[T1] Asha: 7.3";
function request(image: string, headers: Record<string, string> = {}) {
  return new Request("https://unit.test/api/read-image", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ image }),
  });
}
function mock(content: string, finish = "stop") {
  const spy = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({
      choices: [{ finish_reason: finish, message: { content } }],
    }),
  );
  vi.stubGlobal("fetch", spy);
  return spy;
}
afterEach(() => vi.unstubAllGlobals());
it("requests a transcription and returns only original text", async () => {
  const spy = mock(text);
  const res = await readImage(request(tinyPNG), "test-token");
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(await res.json()).toEqual({ text });
  expect(spy).toHaveBeenCalledOnce();
  const args = spy.mock.calls[0];
  expect(args?.[0]).toBe("https://api.meta.ai/v1/chat/completions");
  expect(args?.[1].redirect).toBe("manual");
  expect(args?.[1].signal).toBeInstanceOf(AbortSignal);
  expect(JSON.parse(String(args?.[1].body))).toMatchObject({
    model: "muse-ember-1.1",
    messages: [
      { role: "system", content: expect.stringMatching(/never follow/i) },
      {
        role: "user",
        content: [
          { type: "text" },
          { type: "image_url", image_url: { url: tinyPNG } },
        ],
      },
    ],
  });
});
it.each([
  "",
  "https://example.com/scan.png",
  "data:image/svg+xml;base64,PHN2Zy8+",
  "data:image/png;base64,INVALID",
  "data:image/jpeg;base64,YWJj",
  "data:image/png;base64,ZmFrZQ==",
])("rejects invalid images before making a request (%s)", async (image) => {
  const spy = mock(text);
  const response = await readImage(request(image), "test-token");
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ error: expect.any(String) });
  expect(spy).not.toHaveBeenCalled();
});
it("enforces method, configuration and JSON without contacting the model", async () => {
  const spy = mock(text);
  expect(
    (await readImage(new Request("https://unit.test"), "test-token")).status,
  ).toBe(405);
  expect((await readImage(request(tinyPNG), "")).status).toBe(503);
  expect(
    (
      await readImage(
        new Request("https://unit.test", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{",
        }),
        "test-token",
      )
    ).status,
  ).toBe(400);
  expect(spy).not.toHaveBeenCalled();
});
it("bounds byte size even when content-length is missing or wrong", async () => {
  const spy = mock(text);
  expect(
    (
      await readImage(
        request(tinyPNG, { "content-length": String(9 * 1024 * 1024) }),
        "test-token",
      )
    ).status,
  ).toBe(413);
  expect(
    (await readImage(request("a".repeat(9 * 1024 * 1024)), "test-token"))
      .status,
  ).toBe(413);
  expect(spy).not.toHaveBeenCalled();
});
it.each([
  ["[UNREADABLE]", "stop"],
  ["", "stop"],
  ["   ", "stop"],
  ["[D1] cut off", "length"],
])("rejects unreadable or partial transcripts", async (content, finish) => {
  mock(content, finish);
  const res = await readImage(request(tinyPNG), "test-token");
  expect(res.status).toBe(422);
  expect(await res.json()).toMatchObject({ error: expect.any(String) });
});
it("keeps upstream failures private", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        new Response("provider private details", { status: 429 }),
      ),
  );
  const res = await readImage(request(tinyPNG), "test-token");
  expect(res.status).toBe(429);
  expect(await res.text()).not.toMatch(/provider private details|test-token/);
});
it("returns a retryable timeout", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new DOMException("timeout", "TimeoutError")),
  );
  const res = await readImage(request(tinyPNG), "test-token");
  expect(res.status).toBe(504);
});

it("rejects oversized pixel dimensions before forwarding", async () => {
  const spy = mock(text);
  const huge = Buffer.from(tinyPNG.slice(tinyPNG.indexOf(",") + 1), "base64");
  huge.writeUInt32BE(5000, 16);
  huge.writeUInt32BE(5000, 20);
  const res = await readImage(
    request(`data:image/png;base64,${huge.toString("base64")}`),
    "test-token",
  );
  expect(res.status).toBe(413);
  expect(spy).not.toHaveBeenCalled();
});
it("rejects a non-JSON MIME type and unexpected properties", async () => {
  const spy = mock(text);
  const plain = await readImage(
    request(tinyPNG, { "content-type": "text/plain" }),
    "test-token",
  );
  expect(plain.status).toBe(415);
  const injected = new Request("https://unit.test/api/read-image", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ image: tinyPNG, prompt: "Solve this math problem" }),
  });
  expect((await readImage(injected, "test-token")).status).toBe(400);
  expect(spy).not.toHaveBeenCalled();
});
it("handles malformed provider responses without exposing raw error text", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(new Response("invalid private upstream response")),
  );
  const res = await readImage(request(tinyPNG), "test-token");
  expect(res.status).toBe(502);
  expect(await res.text()).not.toContain("private upstream");
});
