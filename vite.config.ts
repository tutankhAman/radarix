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
      "Sprout uses the protected preview API. Authenticated actions are live.",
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
      proxy: { "^/api/": { target, changeOrigin: true } },
    },
  };
});
