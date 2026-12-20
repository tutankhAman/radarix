import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
export default defineConfig({
  root: "src/context-war",
  publicDir: "../../public",
  plugins: [tailwindcss()],
  build: { outDir: "../../dist-context-war", emptyOutDir: true },
  server: { host: "127.0.0.1", proxy: { "/api": "http://127.0.0.1:8795" } },
});
