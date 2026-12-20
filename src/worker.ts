import { feedResponse } from "./routes/api/feeds";
import { type Bindings, runs } from "./routes/api/runs";
export default {
  fetch(req: Request, env: Bindings) {
    const path = new URL(req.url).pathname;
    if (path.startsWith("/api/feeds/")) return feedResponse(path, req.method);
    switch (path) {
      case "/api/health":
        return req.method === "GET"
          ? Response.json({ status: "ok" })
          : new Response(null, { status: 405 });
      case "/api/runs":
        return req.method === "POST"
          ? runs(req, env)
          : new Response(null, { status: 405 });
      default:
        return new Response(null, { status: 404 });
    }
  },
};
