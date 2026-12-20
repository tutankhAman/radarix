import { A, B } from "../../../../fixtures/morning-five";
import { scenario } from "../../../contracts/feed";

export function feedResponse(path: string, method: string) {
  const match = /^\/api\/feeds\/([^/]+)\/(A|B)$/.exec(path);
  const id = scenario(match?.[1]);
  if (!id) return new Response(null, { status: 404 });
  if (method !== "GET")
    return new Response(null, { status: 405, headers: { Allow: "GET" } });
  const feed = match?.[2];
  const headers = { "Cache-Control": "no-store" };
  if (
    id === "both-down" ||
    (id === "feed-a-down" && feed === "A") ||
    (id === "feed-b-down" && feed === "B")
  )
    return Response.json(
      { error: "Synthetic outage", feed },
      { status: 503, headers },
    );
  const empty = id === "empty";
  const data =
    feed === "A" ? (empty ? { jobs: [] } : A) : empty ? { listings: [] } : B;
  return Response.json(data, { headers });
}
