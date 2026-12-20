import { z } from "zod";
import { fixture } from "../../../workflows/nodes/echo";
import { events } from "../../stream";
import { type DemoEnv, isDemo, reserveDemo } from "./demo";
export type Bindings = DemoEnv & {
  XPECTRUM_API_KEY?: string;
  PROBE_TOKEN?: string;
  LIMIT?: { limit(input: { key: string }): Promise<{ success: boolean }> };
};
const schema = z.strictObject({
  requestId: z.uuid(),
  caseId: z.literal(fixture.caseId),
});
const headers = {
  "cache-control": "no-store",
  "content-type": "application/x-ndjson",
};
function mediaType(message: Request | Response) {
  return message.headers
    .get("content-type")
    ?.split(";", 1)[0]
    ?.trim()
    .toLowerCase();
}
function fail(status: number) {
  return Response.json(
    { error: "Probe unavailable" },
    { status, headers: { "cache-control": "no-store" } },
  );
}
async function stream(
  body: ReadableStream<Uint8Array>,
  writer: WritableStreamDefaultWriter<Uint8Array>,
) {
  const disconnect = new AbortController();
  void writer.closed.catch(() => disconnect.abort());
  const encoder = new TextEncoder();
  const send = (item: unknown) =>
    writer.write(encoder.encode(`${JSON.stringify(item)}\n`));
  try {
    for await (const item of events(body, disconnect.signal)) await send(item);
  } catch {
    if (!disconnect.signal.aborted) await send({ kind: "interrupted" });
  } finally {
    if (!disconnect.signal.aborted) await writer.close();
  }
}
export async function runs(req: Request, env: Bindings) {
  if (
    !env.XPECTRUM_API_KEY ||
    !env.PROBE_TOKEN ||
    env.PROBE_TOKEN.length < 32 ||
    !env.LIMIT
  )
    return fail(503);
  const demo = isDemo(req, env);
  if (!demo && req.headers.get("authorization") !== `Bearer ${env.PROBE_TOKEN}`)
    return fail(401);
  const size = Number(req.headers.get("content-length"));
  if (!size || size > 512 || mediaType(req) !== "application/json")
    return fail(400);
  const input = schema.safeParse(await req.json().catch(() => null));
  if (!input.success) return fail(400);
  try {
    if (!(await env.LIMIT.limit({ key: "probe" })).success) return fail(429);
    if (demo && !(await reserveDemo(env.DB, "probe"))) return fail(429);
    const response = await fetch("https://cloud.xpectrum.dev/v1/runs", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
      headers: {
        authorization: `Bearer ${env.XPECTRUM_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        user: "radar-probe",
        stream: true,
        variables: { caseId: input.data.caseId },
      }),
    });
    if (!response.ok)
      return Response.json(
        { error: "Upstream refused request", status: response.status },
        { status: 502, headers: { "cache-control": "no-store" } },
      );
    if (!response.body || mediaType(response) !== "text/event-stream")
      return Response.json(
        { error: "Expected an event stream" },
        { status: 502, headers: { "cache-control": "no-store" } },
      );
    const channel = new TransformStream<Uint8Array, Uint8Array>();
    void stream(response.body, channel.writable.getWriter()).catch(() =>
      console.warn("Probe stream closed before delivery"),
    );
    return new Response(channel.readable, {
      headers: { ...headers, "x-request-id": input.data.requestId },
    });
  } catch {
    return fail(502);
  }
}
