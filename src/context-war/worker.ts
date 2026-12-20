import { examples } from "./examples";
import { extract } from "./extract";
import { prove } from "./proof";
import { explain, verify } from "./proof/inspect";
import { guardGaps, refine } from "./semantic";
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
    const local = extract(parsed.data);
    const { input: enriched, engine } = await refine(
      local,
      env?.MODEL_API_KEY ?? "",
    );
    const inputRecords = guardGaps(enriched);
    const additions = new Map(
      inputRecords.records
        .filter((r, i) => r !== local.records[i])
        .map((r) => [r.id, r]),
    );
    const result = prove(inputRecords);
    const { case_id, decision, evidence } = result;
    const verification = verify(inputRecords, result);
    const known = new Set(parsed.data.documents.map((d) => d.id));
    if (
      (!verification.valid && decision !== "insufficient_info") ||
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
    if (searchParams.get("explain") !== "1")
      return json({ case_id, decision, evidence });
    // Re-extract each reduced packet so that links and superseded facts
    // are resolved independently after the referenced record disappears.
    const audit =
      parsed.data.documents.length === 1
        ? []
        : evidence.map((id) => {
            const trial = extract({
              ...parsed.data,
              documents: parsed.data.documents.filter((d) => d.id !== id),
            });
            // Retain only validated values from unchanged, still authoritative
            // records. Re-resolve references instead of reusing the full answer.
            trial.records = trial.records.map((r) => {
              const extra = additions.get(r.id);
              return extra?.kind === r.kind &&
                r.supersedes.join() === extra.supersedes.join()
                ? extra
                : r;
            });
            const alternate = prove(trial);
            const policyPresent = trial.records.some(
              (r) => r.kind === "final" || r.kind === "draft",
            );
            return {
              id,
              decision: alternate.decision,
              summary: alternate.summary,
              evidence: policyPresent ? alternate.evidence : [],
            };
          });
    return json({
      ...explain(inputRecords, result, verification),
      engine,
      audit,
    });
  },
};
