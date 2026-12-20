import { examples } from "./examples";
import { extract } from "./extract";
import { prove } from "./proof";
import { packetSchema } from "./types";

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
  async fetch(request: Request): Promise<Response> {
    const { pathname, searchParams } = new URL(request.url);
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers });
    if (pathname === "/api/examples" && request.method === "GET")
      return json(examples);
    if (pathname !== "/api/context-war")
      return json({ error: "Unknown endpoint" }, 404);
    if (request.method !== "POST")
      return json({ error: "Use POST with a JSON packet." }, 405);
    const maxLength = 512 * 1024;
    if (Number(request.headers.get("content-length")) > maxLength)
      return json({ error: "Packet too large." }, 413);
    const raw = await request.text();
    if (raw.length > maxLength)
      return json({ error: "Packet too large." }, 413);
    let input: unknown;
    try {
      input = JSON.parse(raw);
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
    const result = prove(extract(parsed.data));
    const { case_id, decision, evidence } = result;
    const known = new Set(parsed.data.documents.map((d) => d.id));
    if (
      evidence.length < 1 ||
      evidence.length > 5 ||
      new Set(evidence).size !== evidence.length ||
      evidence.some((id) => !known.has(id))
    )
      return json(
        {
          error:
            "No supported proof fits the citation limit. Review the packet.",
        },
        422,
      );
    return json(
      searchParams.get("explain") === "1"
        ? result
        : { case_id, decision, evidence },
    );
  },
};
