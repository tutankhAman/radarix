import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { build } from "esbuild";

const result = await build({
  entryPoints: ["workflows/nodes/echo.ts"],
  bundle: true,
  write: false,
  format: "iife",
  globalName: "probe",
  target: "es2019",
  minify: true,
});
const file = result.outputFiles[0];
if (!file) throw Error("Missing echo bundle");
const source = file.text + "function main(input){return probe.main(input)}\n";
await mkdir("artifacts", { recursive: true });
await writeFile("artifacts/echo.js", source);
console.info(createHash("sha256").update(source).digest("hex"));
