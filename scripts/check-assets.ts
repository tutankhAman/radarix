import { readdirSync, readFileSync } from "node:fs";
import type { FullConfig } from "@playwright/test";

export async function checkAssets(
  files: Map<string, string>,
  load: (path: string) => Promise<Response>,
) {
  for (const [path, expected] of files) {
    const response = await load(path);
    if (!response.ok || (await response.text()) !== expected)
      throw Error(
        `Preview differs from the local build at ${path} (HTTP ${response.status})`,
      );
  }
}

export default async function verifyDeployment(config: FullConfig) {
  const origin = config.projects[0]?.use.baseURL;
  if (!origin) throw Error("Missing preview URL");
  const files = new Map([["/", readFileSync("dist/index.html", "utf8")]]);
  for (const file of readdirSync("dist/assets")) {
    if (!/\.(css|js)$/.test(file)) continue;
    const path = `/assets/${file}`;
    files.set(path, readFileSync(`dist${path}`, "utf8"));
  }
  if (files.size === 1) throw Error("Build the preview assets first");
  await checkAssets(files, (path) =>
    fetch(new URL(path, origin), {
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    }),
  );
}
