import { readFileSync } from "node:fs";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  test,
  vi,
} from "vitest";
import { completeCoverage, type Scope } from "../../src/discovery/contracts";
import { freshness, hour, load } from "../../src/discovery/store";
import worker from "../../src/worker";

const runtime = new Miniflare(
  convertV4MiniflareOptions({
    workers: [
      {
        name: "index",
        script: "export default {fetch(){return new Response()}}",
        modules: true,
        d1Databases: ["DB"],
      },
    ],
  }),
);
const db = await runtime.getD1Database("DB", "index");

beforeAll(async () => {
  for (const stmt of readFileSync(
    "migrations/0003_discovery.sql",
    "utf8",
  ).split(";"))
    if (stmt.trim()) await db.prepare(stmt).run();
});
beforeEach(async () => {
  await db.exec("DELETE FROM discovery_sources");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
afterAll(() => runtime.dispose());

function feeds(failFirst?: Response) {
  let greenhouse = 0;
  const visited: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = new URL(
      input instanceof Request ? input.url : input.toString(),
    );
    visited.push(url.origin + url.pathname);
    if (url.hostname === "api.lever.co") return Response.json([]);
    if (url.hostname === "api.ashbyhq.com") return Response.json({ jobs: [] });
    const slug = url.pathname.match(/^\/v1\/boards\/([^/]+)\/jobs$/)?.[1];
    if (url.hostname !== "boards-api.greenhouse.io" || !slug)
      return new Response(null, { status: 403 });
    greenhouse++;
    if (failFirst && greenhouse === 1) return failFirst;
    return Response.json({
      jobs: ["Bengaluru", "Worldwide"].map((name, i) => {
        const id = greenhouse * 10 + i;
        return {
          id,
          title: "Software Engineer Intern",
          location: { name },
          absolute_url: `https://job-boards.greenhouse.io/${slug}/jobs/${id}`,
          updated_at: new Date().toISOString(),
        };
      }),
    });
  });
  return visited;
}

async function cycle(visited: string[]) {
  vi.useFakeTimers({ toFake: ["Date"] });
  const start = Date.now();
  for (let tick = 0; tick < 10; tick++) {
    vi.setSystemTime(start + tick * hour);
    await runTick(tick);
    expect(visited).toHaveLength((tick + 1) * 10);
  }
}

function read(scope: Scope) {
  return load(db, "greenhouse", scope, new AbortController().signal);
}

test("ten scheduled refreshes visit 100 distinct boards without invoking Xpectrum and serve both scopes offline", async () => {
  const visited = feeds();
  await cycle(visited);
  expect(new Set(visited).size).toBe(100);
  expect(
    [...new Set(visited.map((url) => new URL(url).hostname))].sort(),
  ).toEqual(["api.ashbyhq.com", "api.lever.co", "boards-api.greenhouse.io"]);
  const india = await read("india");
  expect(completeCoverage(india)).toBe(true);
  expect(
    new Set(india.listings.map((row) => row.company)).size,
  ).toBeGreaterThan(1);
  expect(india.listings.some((row) => row.location === "Bengaluru")).toBe(true);
  const worldwide = await read("worldwide");
  expect(worldwide.listings.length).toBeGreaterThan(0);
  expect(worldwide.listings.every((row) => row.location === "Worldwide")).toBe(
    true,
  );
  expect(visited).toHaveLength(100);
});

test("disabled discovery skips background refresh", async () => {
  const visited = feeds();
  await worker.scheduled(
    { scheduledTime: 0 },
    { DB: db, DISCOVERY_DISABLED: "true" },
  );
  expect(visited).toEqual([]);
});

test("one unavailable employer marks coverage partial and leaves other employers usable", async () => {
  const visited = feeds(new Response(null, { status: 503 }));
  await cycle(visited);
  const result = await read("india");
  expect(result.status).toBe("ok");
  expect(result.listings.length).toBeGreaterThan(0);
  expect(completeCoverage(result)).toBe(false);
  expect(result.missingBoards).toBe(1);
  expect(visited).toHaveLength(100);
});

test("expired board records cannot supply listings during an outage", async () => {
  await cycle(feeds());
  const expired = await db
    .prepare(
      "UPDATE discovery_sources SET until_ms=0 WHERE source LIKE 'board:%'",
    )
    .run();
  expect(expired.meta.changes).toBeGreaterThan(0);
  vi.stubGlobal("fetch", async () => new Response(null, { status: 503 }));
  const result = await read("india");
  expect(result.listings).toEqual([]);
  expect(completeCoverage(result)).toBe(false);
});

function runTick(index: number) {
  return worker.scheduled({ scheduledTime: index * hour }, { DB: db });
}

test("concurrent redeliveries after a successful refresh share the stored results", async () => {
  const visited = feeds();
  await runTick(0);
  expect(visited).toHaveLength(10);
  await Promise.all([runTick(0), runTick(0)]);
  expect(visited).toHaveLength(10);
});

test("an expired board recovers on the next cycle", async () => {
  const visited = feeds(new Response(null, { status: 503 }));
  await runTick(0);
  const partial = await read("india");
  const expired = await db
    .prepare(
      "UPDATE discovery_sources SET until_ms=0 WHERE source LIKE 'board:%' AND json_extract(batch,'$.status')='failed'",
    )
    .run();
  expect(expired.meta.changes).toBe(1);
  await runTick(10);
  expect(visited).toHaveLength(11);
  expect(visited[10]).toBe(visited[0]);
  const restored = await read("india");
  expect(restored.listings.length).toBe(partial.listings.length + 2);
  expect(restored.missingBoards).toBe((partial.missingBoards ?? 0) - 1);
});

test("a board's Retry-After spans cycles without delaying other boards", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const now = Date.now();
  const visited = feeds(
    new Response(null, { status: 429, headers: { "Retry-After": "54000" } }),
  );
  await runTick(0);
  const throttled = visited[0];
  expect(visited).toHaveLength(10);
  vi.setSystemTime(now + 10 * hour);
  await runTick(10);
  expect(visited).toHaveLength(19);
  expect(visited.slice(10)).not.toContain(throttled);
  vi.setSystemTime(now + 20 * hour);
  await runTick(20);
  expect(visited).toHaveLength(29);
  expect(visited.slice(19)).toContain(throttled);
});

test("a short Retry-After allows the next regular refresh", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const visited = feeds(
    new Response(null, { status: 429, headers: { "Retry-After": "60" } }),
  );
  await runTick(0);
  vi.setSystemTime(Date.now() + 10 * hour);
  await runTick(10);
  expect(visited).toHaveLength(20);
});

test("hourly trigger retains earlier boards through the rotation and expires missed refreshes", async () => {
  expect(
    JSON.parse(readFileSync("wrangler.json", "utf8")).triggers.crons,
  ).toEqual(["0 * * * *"]);
  const visited = feeds();
  await cycle(visited);
  const before = await read("india");
  expect(freshness(before)).toBeGreaterThan(Date.now());
  vi.setSystemTime(Date.now() + hour);
  await runTick(10);
  expect(visited).toHaveLength(110);
  expect(completeCoverage(await read("india"))).toBe(true);
  vi.setSystemTime(Date.now() + 11 * hour);
  expect((await read("india")).listings).toHaveLength(0);
});
