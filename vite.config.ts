import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(({ command, mode }) => {
  const local = mode === "worker";
  const target = local
    ? "http://127.0.0.1:8787"
    : "https://sprout-radar-probe.tutankhaman.workers.dev";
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
          target,
          changeOrigin: true,
          configure(proxy) {
            proxy.on("proxyReq", (upstream, req) => {
              if (req.headers.origin === `http://${req.headers.host}`)
                upstream.setHeader("origin", target);
            });
          },
        },
        "^/api/": { target, changeOrigin: true },
      },
    },
  };
});
