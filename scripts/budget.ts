import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const sizes = readdirSync("dist/assets")
  .filter((name) => name.endsWith(".js"))
  .map((name) => gzipSync(readFileSync(`dist/assets/${name}`)).length);
const bytes = sizes.reduce((a, b) => a + b, 0);
console.info(bytes, "gzip bytes");
if (!bytes || bytes > 160 * 1024) throw Error("Missing or oversized entry");
