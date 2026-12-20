import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ command, mode }) => {
  const local = mode === "worker";
  const target = local
    ? "http://127.0.0.1:8787"
    : "https://sprout-radar-probe.tutankhaman.workers.dev";
  const localAccounts =
    mode === "development" &&
    loadEnv(mode, process.cwd(), "RADARIX_").RADARIX_LOCAL_ACCOUNTS === "true";
  const accountTarget = localAccounts ? "http://127.0.0.1:8791" : target;
  if (command === "serve" && localAccounts)
    console.info(
      "Local accounts enabled. Start wrangler dev --local --port 8791 for login and profiles.",
    );
  if (command === "serve" && !local)
    console.info(
      "Radarix uses the live demo API. Running workflows can consume credits.",
    );
  return {
    plugins: [tailwindcss(), ...(command === "serve" ? [react()] : [])],
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      fs: {
        deny: [
          ".env",
          ".env.*",
          ".dev.vars*",
          "*.{crt,pem,key}",
          "**/{.git,.wrangler,private,context}/**",
        ],
      },
      proxy: {
        "^/api/(profile|auth/)": {
          target: accountTarget,
          changeOrigin: true,
          configure(proxy) {
            proxy.on("proxyReq", (upstream, req) => {
              if (req.headers.origin === `http://${req.headers.host}`)
                upstream.setHeader("origin", accountTarget);
            });
          },
        },
        "^/api/": { target, changeOrigin: true },
      },
    },
  };
});
