import { analyze } from "./analyze";
import { examples } from "./examples";
import { suggestQuestion } from "./question";
import { packetSchema } from "./types";
import { readImage } from "./vision";

const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, GET, OPTIONS",
  "access-control-allow-headers": "Content-Type",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
};
function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers });
}
export default {
  async fetch(
    request: Request,
    env?: { RELEASE?: string; MODEL_API_KEY?: string },
  ): Promise<Response> {
    const { pathname, searchParams } = new URL(request.url);
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers });
    if (pathname === "/api/version" && request.method === "GET")
      return json({ commit: env?.RELEASE ?? "local" });
    if (pathname === "/api/examples" && request.method === "GET")
      return json(examples);
    if (pathname === "/api/suggest-question")
      return suggestQuestion(request, env?.MODEL_API_KEY ?? "");
    if (pathname === "/api/read-image")
      return readImage(request, env?.MODEL_API_KEY ?? "");
    if (pathname !== "/api/context-war")
      return json({ error: "Unknown endpoint" }, 404);
    if (request.method !== "POST")
      return json({ error: "Use POST with a JSON packet." }, 405);
    const maxLength = 512 * 1024;
    if (Number(request.headers.get("content-length")) > maxLength)
      return json({ error: "Packet too large." }, 413);
    const raw = await request.arrayBuffer();
    if (raw.byteLength > maxLength)
      return json({ error: "Packet too large." }, 413);
    let input: unknown;
    try {
      input = JSON.parse(new TextDecoder().decode(raw));
    } catch {
      return json({ error: "Check that your packet is valid JSON." }, 400);
    }
    const parsed = packetSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return json(
        {
          error: issue
            ? `${issue.path.join(".") || "Packet"}: ${issue.message}`
            : "Invalid packet.",
        },
        400,
      );
    }
    const detailed = searchParams.get("explain") === "1";
    const result = await analyze(
      parsed.data,
      env?.MODEL_API_KEY ?? "",
      detailed,
    );
    if (!result)
      return json(
        {
          error:
            "No supported proof fits the citation limit. Review the packet.",
        },
        422,
      );
    const { case_id, decision, evidence } = result;
    return json(detailed ? result : { case_id, decision, evidence });
  },
};
