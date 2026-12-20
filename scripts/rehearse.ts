import { inspectFeeds } from "./inspect-feeds";

const caseId = process.argv[2] ?? "morning-five";
const result = await inspectFeeds(caseId, (url, options) =>
  fetch(new URL(new URL(url).pathname, "http://127.0.0.1:8787"), options),
);
console.log(
  JSON.stringify({ mode: "Local synthetic rehearsal", ...result }, null, 2),
);
if (result.status === "unavailable" && caseId !== "both-down")
  process.exitCode = 1;
