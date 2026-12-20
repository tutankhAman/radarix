import { discovery } from "./discovery/api";
import { refreshBoards } from "./discovery/board-index";
import type { FitEnv } from "./discovery/fit/api";
import { type AuthEnv, login } from "./routes/api/auth";
import { feedResponse } from "./routes/api/feeds";
import { studentProfile } from "./routes/api/profile";
import { radar } from "./routes/api/radar";
import { runs } from "./routes/api/runs";
export default {
  async scheduled(
    { scheduledTime }: { scheduledTime: number },
    env: {
      DB?: import("@cloudflare/workers-types").D1Database;
      DISCOVERY_DISABLED?: string;
    },
  ) {
    if (env.DB && env.DISCOVERY_DISABLED !== "true")
      await refreshBoards(env.DB, scheduledTime);
  },
  fetch(
    req: Request,
    env: AuthEnv &
      FitEnv & {
        DISCOVERY_API_KEY?: string;
        DISCOVERY_DISABLED?: string;
        ASSETS?: { fetch(req: Request): Promise<Response> };
      },
    ctx?: { waitUntil(promise: Promise<unknown>): void },
  ) {
    const path = new URL(req.url).pathname;
    if (path.startsWith("/api/auth/")) return login(req, env, path);
    if (path === "/api/profile") return studentProfile(req, env);
    if (path.startsWith("/api/discovery/")) {
      const response = discovery(req, env, path);
      // Finish shared cache writes and any already-paid run even after a disconnect.
      if (req.method === "POST") ctx?.waitUntil(response);
      return response;
    }
    if (path.startsWith("/api/feeds/")) return feedResponse(path, req.method);
    if (
      (path === "/judge" ||
        path === "/discover" ||
        path === "/archive" ||
        path === "/probe") &&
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
