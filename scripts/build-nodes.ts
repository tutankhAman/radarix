import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { build } from "esbuild";

await mkdir("artifacts", { recursive: true });
for (const name of [
  "echo",
  "scheduled",
  "context",
  "retry",
  "health",
  "normalize",
  "merge",
  "deadline",
  "eligibility",
  "review",
  "score",
  "rank",
  "digest",
  "output",
  "outageResult",
]) {
  const result = await build({
    entryPoints: [`workflows/nodes/${name}.ts`],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "probe",
    target: "es2019",
    minify: true,
  });
  const file = result.outputFiles[0];
  if (!file) throw Error(`Missing ${name} bundle`);
  const source = `${file.text}function main(input){return probe.main(input)}\n`;

  await writeFile(`artifacts/${name}.js`, source);
  console.info(name, createHash("sha256").update(source).digest("hex"));
}
