import { afterEach, expect, test, vi } from "vitest";
import { runs } from "../../src/routes/api/runs";
import { fixture } from "../../workflows/nodes/echo";

const token = "x".repeat(40);
const env = {
  XPECTRUM_API_KEY: "private",
  PROBE_TOKEN: token,
  LIMIT: { limit: async () => ({ success: true }) },
};
const payload = { requestId: crypto.randomUUID(), caseId: fixture.caseId };
function request(body: unknown = payload, key = token) {
  return new Request("https://local/api/runs", {
    method: "POST",
    headers: {
      "content-length": String(JSON.stringify(body).length),
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
}
afterEach(() => {
  vi.unstubAllGlobals();
});
test("denies missing bindings, bad credentials, unknown fields and excessive calls before spending credits", async () => {
  const upstream = vi.fn();
  vi.stubGlobal("fetch", upstream);
  expect((await runs(request(), {})).status).toBe(503);
  expect((await runs(request(payload, "no"), env)).status).toBe(401);
  for (const body of [
    {},
    { ...payload, url: "https://other" },
    { ...payload, caseId: "other" },
  ])
    expect((await runs(request(body), env)).status).toBe(400);
  expect(
    (
      await runs(request(), {
        ...env,
        LIMIT: { limit: async () => ({ success: false }) },
      })
    ).status,
  ).toBe(429);
  expect(upstream).not.toHaveBeenCalled();
});
test.each([true, false])("handles HTTP 200 with success=%s", async (ok) => {
  const id = crypto.randomUUID();
  const data = [
    { id, object: "run.started" },
    ok
      ? {
          id,
          object: "run.completed",
          status: "succeeded",
          outputs: { ...fixture, secret: "private" },
        }
      : { object: "error", message: "private" },
  ];
  const upstream = vi.fn(
    async () =>
      new Response(
        `${data.map((x) => `data: ${JSON.stringify(x)}\n\n`).join("")}data: [DONE]\n\n`,
        { headers: { "content-type": "text/event-stream" } },
      ),
  );
  vi.stubGlobal("fetch", upstream);
  const response = await runs(request(), env);
  const text = await response.text();
  expect(upstream).toHaveBeenCalledWith(
    "https://cloud.xpectrum.dev/v1/runs",
    expect.objectContaining({ redirect: "error" }),
  );
  expect(text).not.toContain("private");
  expect(text).toContain(ok ? "completed" : "interrupted");
  expect(text.includes("A-101")).toBe(ok);
});
test("disconnect releases the upstream reader", async () => {
  const cancel = vi.fn();
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(
        new TextEncoder().encode(
          `data: ${JSON.stringify({ object: "run.started", id: crypto.randomUUID() })}\n\n`,
        ),
      );
    },
    cancel,
  });
  vi.stubGlobal(
    "fetch",
    async () =>
      new Response(body, { headers: { "content-type": "text/event-stream" } }),
  );
  const reader = (await runs(request(), env)).body?.getReader();
  await reader?.read();
  await reader?.cancel();
  await vi.waitFor(() => expect(cancel).toHaveBeenCalledOnce(), {
    timeout: 300,
  });
});
test("reports the upstream status without disclosing the error body", async () => {
  vi.stubGlobal("fetch", async () => new Response("secret", { status: 403 }));
  const result = await runs(request(), env);
  expect(result.status).toBe(502);
  expect(await result.json()).toEqual({
    error: "Upstream refused request",
    status: 403,
  });
});

test.each([
  ["text/event-stream-invalid", 502],
  ["Text/Event-Stream; charset=utf-8", 200],
])(
  "recognizes the exact upstream media type %s",
  async (contentType, status) => {
    vi.stubGlobal(
      "fetch",
      async () =>
        new Response("data: [DONE]\n\n", {
          headers: { "Content-Type": contentType },
        }),
    );
    const response = await runs(request(), env);
    expect(response.status).toBe(status);
    await response.text();
  },
);
test("allows JSON parameters but rejects similar media types", async () => {
  const req = request();
  req.headers.set("Content-Type", "Application/Json; charset=utf-8");
  vi.stubGlobal("fetch", async () => new Response(null, { status: 403 }));
  expect((await runs(req, env)).status).toBe(502);
  const invalid = request();
  invalid.headers.set("Content-Type", "application/jsonp");
  expect((await runs(invalid, env)).status).toBe(400);
});
