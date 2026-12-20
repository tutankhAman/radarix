import { A, B } from "../../../../fixtures/morning-five";
import { multiple } from "../../../../fixtures/multiple-match";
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
  const jobs =
    id === "empty" || id === "missing-eligibility"
      ? []
      : id === "multiple-match"
        ? multiple
        : A.jobs;
  const listings =
    id === "empty" || id === "multiple-match"
      ? []
      : id === "missing-eligibility"
        ? B.listings.filter((row) => row.key === "B-202")
        : B.listings;
  const corrected =
    id === "review-2027" || id === "review-2028"
      ? listings.map((row) =>
          row.key === "B-202" ? { ...row, eligible: id.slice(-4) } : row,
        )
      : listings;
  const data = feed === "A" ? { jobs } : { listings: corrected };
  return Response.json(data, { headers });
}
