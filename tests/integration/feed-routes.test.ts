import { expect, test } from "vitest";
import worker from "../../src/worker";

async function get(path: string, method = "GET") {
  return worker.fetch(
    new Request("https://example.org/api/feeds/" + path, { method }),
    {},
  );
}
test("approved synthetic sources serve distinct raw formats", async () => {
  const a = await get("morning-five/A"),
    b = await get("morning-five/B");
  expect(a.status).toBe(200);
  expect(await a.json()).toMatchObject({
    jobs: [{ id: "A-101" }, { id: "A-102" }, { id: "A-103" }],
  });
  expect(await b.json()).toMatchObject({
    listings: [{ key: "B-201" }, { key: "B-202" }],
  });
});
test("only the requested outage is simulated", async () => {
  expect((await get("feed-b-down/B")).status).toBe(503);
  expect(await (await get("feed-b-down/A")).text()).toBe(
    await (await get("morning-five/A")).text(),
  );
  for (const path of [
    "evaluation/A",
    "morning-five/C",
    "constructor/A",
    "morning-five/A/other",
  ])
    expect((await get(path)).status).toBe(404);
  expect((await get("morning-five/A", "POST")).status).toBe(405);
});
