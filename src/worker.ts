import { discovery } from "./discovery/api";
import { feedResponse } from "./routes/api/feeds";
import { type RadarEnv, radar } from "./routes/api/radar";
import { runs } from "./routes/api/runs";
export default {
  fetch(
    req: Request,
    env: RadarEnv & {
      DISCOVERY_API_KEY?: string;
      DISCOVERY_DISABLED?: string;
      ASSETS?: { fetch(req: Request): Promise<Response> };
    },
  ) {
    const path = new URL(req.url).pathname;
    if (path.startsWith("/api/discovery/")) return discovery(req, env, path);
    if (path.startsWith("/api/feeds/")) return feedResponse(path, req.method);
    if (
      (path === "/discover" || path === "/archive" || path === "/probe") &&
      req.method === "GET" &&
      env.ASSETS
    )
      return env.ASSETS.fetch(new Request(new URL("/", req.url)));
    if (
      (path === "/api/runs" && req.headers.has("x-sprout-session")) ||
      /^\/api\/(runs|reviews|archive)\//.test(path)
    )
      return radar(req, env, path);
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
