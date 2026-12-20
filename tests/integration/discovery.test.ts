import { readFileSync } from "node:fs";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { afterAll, beforeAll, expect, test } from "vitest";
import { expires } from "../../src/discovery/ui/client";

const runtime = new Miniflare(
  convertV4MiniflareOptions({
    workers: [
      {
        name: "storage",
        script: "export default {fetch(){return new Response()}}",
        modules: true,
        d1Databases: ["DB"],
      },
    ],
  }),
);
const db = await runtime.getD1Database("DB", "storage");

import { afterEach, beforeEach, vi } from "vitest";
import {
  type Batch,
  type Discovery,
  sources,
} from "../../src/discovery/contracts";
import { fetchSource } from "../../src/discovery/providers";
import worker from "../../src/worker";
import { main } from "../../workflows/discovery";

vi.mock("../../src/discovery/providers", () => ({ fetchSource: vi.fn() }));
beforeAll(async () => {
  await db.prepare(readFileSync("migrations/0004_fit.sql", "utf8")).run();
  for (const stmt of readFileSync(
    "migrations/0003_discovery.sql",
    "utf8",
  ).split(";"))
    if (stmt.trim()) await db.prepare(stmt).run();
});
afterAll(() => runtime.dispose());
const token = "T".repeat(36),
  owner = crypto.randomUUID();
const env = {
  DB: db,
  DISCOVERY_API_KEY: "private",
  PROBE_TOKEN: token,
  LIMIT: { limit: vi.fn(async () => ({ success: true })) },
};
const query = () => ({
  requestId: crypto.randomUUID(),
  scope: "india",
  profileId: "class-2027",
});
function call(
  input: object | string,
  session: string = owner,
  auth = token,
  bindings: typeof env = env,
  signal: AbortSignal | null = null,
  ctx?: { waitUntil: (promise: Promise<unknown>) => void },
) {
  const get = typeof input === "string",
    body = get ? "" : JSON.stringify(input);
  return worker.fetch(
    new Request(
      `https://example.com/api/discovery/runs${get ? `/${input}` : ""}`,
      {
        method: get ? "GET" : "POST",
        signal,
        headers: {
          authorization: `Bearer ${auth}`,
          "x-sprout-session": session,
          "content-type": "application/json",
          "content-length": String(body.length),
        },
        body: get ? null : body,
      },
    ),
    bindings,
    ctx,
  );
}
const source = vi.mocked(fetchSource);
const invoke = vi.fn(async (_url: string, options: RequestInit) => {
  const { variables } = JSON.parse(String(options.body));
  return Response.json({
    id: crypto.randomUUID(),
    status: "succeeded",
    error: "",
    outputs: main(variables),
  });
});
function batch(): Batch {
  const now = Date.now();
  return {
    source: "jobicy",
    checkedAt: new Date(now).toISOString(),
    status: "ok",
    truncated: false,
    rejected: 0,
    retryAfter: null,
    listings: [
      {
        source: "jobicy",
        id: "jobicy:1",
        company: "Secret Company",
        details: {
          state: "read",
          closing: "unknown",
          date: null,
          conflict: false,
          open: false,
          findings: [],
        },
        title: "Example",
        location: "India",
        role: "junior",
        url: "https://jobicy.com/jobs/1-example",
        publishedAt: new Date(now - 5000).toISOString(),
        expiresAt: new Date(now + 600000).toISOString(),
        deadline: null,
        cohorts: null,
        region: "yes",
        skills: ["sql"],
      },
    ],
  };
}
beforeEach(async () => {
  await db.exec(
    "DELETE FROM discovery_fit;DELETE FROM discovery_sources; DELETE FROM discovery_runs;",
  );
  vi.clearAllMocks();
  source.mockImplementation(async (name) =>
    name === "jobicy"
      ? batch()
      : {
          ...batch(),
          source: name,
          status: "throttled",
          retryAfter: 120,
          listings: [],
        },
  );
  vi.stubGlobal("fetch", invoke);
});
afterEach(() => {
  vi.unstubAllGlobals();
});
test("strict session, key, switch and query validation before any external work", async () => {
  expect((await call(query(), owner, "bad")).status).toBe(401);
  expect((await call(query(), "bad")).status).toBe(401);
  expect(
    (await call(query(), owner, token, { ...env, DISCOVERY_API_KEY: "" }))
      .status,
  ).toBe(503);
  for (const edit of [
    { scope: "any" },
    { profileId: "me" },
    { url: "http://example.com" },
    { clock: 1 },
  ])
    expect((await call({ ...query(), ...edit })).status).toBe(400);
  expect(source).not.toHaveBeenCalled();
  expect(invoke).not.toHaveBeenCalled();
});
test("one paid invocation under contention, opaque inputs, scoped read and replay", async () => {
  const q = query();
  const responses = await Promise.all([call(q), call(q)]);
  expect(responses.map((r) => r.status)).toContain(200);
  const first = (await responses.find((r) => r.ok)?.json()) as {
    result: Discovery;
  };
  expect(first.result.status).toBe("partial");
  expect(first.result.leads[0]?.action).toBe("review");
  expect(JSON.stringify(invoke.mock.calls)).not.toMatch(
    /Secret Company|Example|jobicy|India|sql|class-2027|https:\/\/jobicy/,
  );
  expect(await (await call(q)).json()).toEqual(first);
  expect(await (await call(q.requestId)).json()).toEqual(first);
  expect((await call(q.requestId, crypto.randomUUID())).status).toBe(404);
  expect((await call({ ...q, scope: "worldwide" })).status).toBe(409);
  expect(invoke).toHaveBeenCalledTimes(1);
  expect(
    (
      await call({
        ...query(),
        profileId: "class-2028",
        snapshotId: q.requestId,
      })
    ).status,
  ).toBe(409);
  expect(invoke).toHaveBeenCalledTimes(1);
  expect((await call(query())).status).toBe(200);
  expect(source).toHaveBeenCalledTimes(sources.length);
});
test("expired snapshot cannot start comparison or replay", async () => {
  const q = query();
  expect((await call(q)).status).toBe(200);
  await db.prepare("UPDATE discovery_runs SET until_ms=1").run();
  for (const item of [q, q.requestId, { ...query(), snapshotId: q.requestId }])
    expect((await call(item)).status).toBe(410);
  expect(invoke).toHaveBeenCalledTimes(1);
});
test("untrusted graph results fail closed and cannot trigger a fresh charge on retry", async () => {
  invoke.mockResolvedValueOnce(
    Response.json({
      id: crypto.randomUUID(),
      status: "succeeded",
      outputs: { result: { decisions: [] } },
    }),
  );
  const q = query();
  expect((await call(q)).status).toBe(502);
  expect((await call(q)).status).toBe(410);
  expect(invoke).toHaveBeenCalledTimes(1);
});
test("a class switch reuses saved coverage only when the employer lists eligible cohorts", async () => {
  const b = batch();
  if (b.listings[0]) b.listings[0].cohorts = [2027];
  source.mockResolvedValueOnce(b);
  const q = query();
  expect((await call(q)).status).toBe(200);
  const reply = await call({
    ...query(),
    profileId: "class-2028",
    snapshotId: q.requestId,
  });
  expect(await reply.json()).toMatchObject({
    result: { leads: [{ action: "excluded" }] },
  });
  expect(source).toHaveBeenCalledTimes(sources.length);
});
test("short-lived listings cannot spoil the other source or start expiring paid work", async () => {
  const b = batch();
  if (b.listings[0])
    b.listings[0].expiresAt = new Date(Date.now() + 12000).toISOString();
  source.mockResolvedValueOnce(b);
  expect(await (await call(query())).json()).toMatchObject({
    result: { leads: [] },
  });
});
test("preserve useful rows while marking a missing internship query partial", async () => {
  source
    .mockResolvedValueOnce({ ...batch(), internshipFailure: "failed" })
    .mockResolvedValueOnce({
      ...batch(),
      source: "himalayas",
      status: "empty",
      listings: [],
    });
  const data = (await (await call(query())).json()) as { result: Discovery };
  expect(
    Date.parse(data.result.validUntil) - Date.parse(data.result.observedAt),
  ).toBe(60000);
  expect(data).toMatchObject({
    result: { status: "partial", leads: [{ id: "jobicy:1" }] },
  });
});
test("incomplete coverage retries after provider backoff", async () => {
  source.mockResolvedValueOnce({
    ...batch(),
    internshipFailure: "throttled",
    retryAfter: 85,
  });
  expect((await call(query())).status).toBe(200);
  const row = await db
    .prepare("SELECT until_ms FROM discovery_sources WHERE source='jobicy'")
    .first<{ until_ms: number }>();
  const delay = (row?.until_ms ?? 0) - Date.now();
  expect(delay).toBeGreaterThan(80000);
  expect(delay).toBeLessThanOrEqual(85000);
});
test("a disconnected search cannot spend credits or turn shared coverage into an outage", async () => {
  const client = new AbortController();
  source.mockImplementation(async (name, _scope, signal) => {
    client.abort();
    signal.throwIfAborted();
    return name === "jobicy"
      ? batch()
      : { ...batch(), source: name, status: "empty", listings: [] };
  });
  const cancelled = query();
  const ctx = { waitUntil: vi.fn() };
  expect(
    (await call(cancelled, owner, token, env, client.signal, ctx)).ok,
  ).toBe(false);
  expect(invoke).not.toHaveBeenCalled();
  expect(ctx.waitUntil).toHaveBeenCalledOnce();
  expect((await call(cancelled)).status).toBe(410);
  expect(await (await call(query())).json()).toMatchObject({
    result: { status: "complete", leads: [{ id: "jobicy:1" }] },
  });
  expect(source).toHaveBeenCalledTimes(sources.length);
  expect(invoke).toHaveBeenCalledTimes(1);
});
test("two sessions share source refreshes without sharing paid run results", async () => {
  const q = query();
  const responses = await Promise.all([call(q), call(q, crypto.randomUUID())]);
  const runs = await Promise.all(
    responses.map(
      async (r) => ((await r.json()) as { result: Discovery }).result,
    ),
  );
  expect(new Set(runs.map((r) => r.runId)).size).toBe(2);
  expect(source).toHaveBeenCalledTimes(sources.length);
  expect(invoke).toHaveBeenCalledTimes(2);
});
test("partial runs cannot outlive even one listing", async () => {
  const partial = batch();
  const expiry = Date.now() + 50000;
  for (const row of partial.listings)
    row.expiresAt = new Date(expiry).toISOString();
  source.mockResolvedValueOnce({ ...partial, internshipFailure: "failed" });
  const data = (await (await call(query())).json()) as { result: Discovery };
  expect(Date.parse(data.result.validUntil)).toBe(expiry);
});
test("a disconnect after paid dispatch leaves a readable result", async () => {
  const client = new AbortController(),
    q = query();
  invoke.mockImplementationOnce(async (_url, options) => {
    client.abort();
    options.signal?.throwIfAborted();
    return Response.json({
      id: crypto.randomUUID(),
      status: "succeeded",
      outputs: main(JSON.parse(String(options.body)).variables),
    });
  });
  await call(q, owner, token, env, client.signal, { waitUntil: vi.fn() });
  expect((await call(q.requestId)).status).toBe(200);
  expect(invoke).toHaveBeenCalledOnce();
});
test("an interrupted lease waiter still finishes its other shared provider write", async () => {
  const client = new AbortController();
  await db
    .prepare(
      "INSERT INTO discovery_sources(source,scope,lease,until_ms) VALUES('himalayas','india','other',?)",
    )
    .bind(Date.now() + 12000)
    .run();
  source.mockImplementationOnce(async () => {
    client.abort();
    await new Promise((resolve) => setTimeout(resolve, 650));
    return batch();
  });
  const pending: Promise<unknown>[] = [];
  await call(query(), owner, token, env, client.signal, {
    waitUntil: (promise) => pending.push(promise),
  });
  await Promise.all(pending);
  const saved = await db
    .prepare("SELECT batch FROM discovery_sources WHERE source='jobicy'")
    .first<{ batch: string | null }>();
  expect(saved?.batch).toBeTruthy();
  expect(invoke).not.toHaveBeenCalled();
});
test.each([
  { counts: [60, 60, 60, 60, 60], omitted: [44, 44, 44, 44, 44] },
  { counts: [60, 60, 3, 0, 0], omitted: [21, 22, 0, 0, 0] },
  { counts: [0, 0, 0, 0, 80], omitted: [0, 0, 0, 0, 0] },
])(
  "share the 80 decision budget across boards with $counts listings",
  async ({ counts, omitted }) => {
    const [sample] = batch().listings;
    if (!sample) throw Error("Missing example");
    source.mockImplementation(async (name) => ({
      ...batch(),
      source: name,
      status: counts[sources.indexOf(name)] ? "ok" : "failed",
      listings: Array.from(
        { length: counts[sources.indexOf(name)] ?? 0 },
        (_, i) => ({
          ...sample,
          source: name,
          id: `${name}:${i}`,
          url: `https://${name}.com/jobs/${i}`,
        }),
      ),
    }));
    const response = await call(query());
    expect(response.status).toBe(200);
    const { result } = (await response.json()) as {
      result: Discovery;
    };
    expect(result.leads).toHaveLength(80);
    expect(result.coverage.map((c) => c.omitted)).toEqual(omitted);
    expect(result.status).toBe(counts.includes(0) ? "partial" : "complete");
    for (const [i, provider] of sources.entries()) {
      const expected = (counts[i] ?? 0) - (omitted[i] ?? 0);
      expect(
        result.leads
          .filter((row) => row.source === provider)
          .map((row) => row.id),
      ).toEqual(Array.from({ length: expected }, (_, j) => `${provider}:${j}`));
    }
    expect(invoke).toHaveBeenCalledOnce();
  },
);
test("overflow favors region, cohort, open deadlines and internships over earlier weak matches", async () => {
  const sample = batch().listings[0];
  if (!sample?.details) throw Error("missing fixture");
  const timed = { ...sample.details, closing: "instant" as const };
  const past = new Date(Date.now() - 60000).toISOString();
  const future = new Date(Date.now() + 600000).toISOString();
  const listings: Batch["listings"] = [
    { ...sample, region: "no" },
    { ...sample, cohorts: [2028] },
    { ...sample, details: timed, deadline: past },
    { ...sample, region: "unknown" },
    ...Array.from({ length: 80 }, () => sample),
    { ...sample, role: "internship" },
    { ...sample, cohorts: [2027] },
    { ...sample, details: timed, deadline: future },
  ];
  source.mockResolvedValueOnce({
    ...batch(),
    listings: listings.map((row, i) => ({
      ...row,
      id: `jobicy:${i + 1}`,
      url: `https://jobicy.com/jobs/${i + 1}-example`,
    })),
  });
  const { result } = (await (await call(query())).json()) as {
    result: Discovery;
  };
  expect(result.coverage[0]?.omitted).toBe(7);
  expect(result.leads.map((row) => row.id).sort()).toEqual(
    [
      ...Array.from({ length: 77 }, (_, i) => `jobicy:${i + 5}`),
      "jobicy:85",
      "jobicy:86",
      "jobicy:87",
    ].sort(),
  );
});
test("a passed application deadline remains auditable when capacity allows", async () => {
  const data = batch();
  const row = data.listings[0];
  if (!row?.details) throw Error("missing fixture");
  row.details.closing = "instant";
  row.deadline = new Date(Date.now() - 60000).toISOString();
  source.mockResolvedValueOnce(data);
  expect(await (await call(query())).json()).toMatchObject({
    result: { leads: [{ id: row.id, action: "expired" }] },
  });
});
test("80 private descriptions become anonymous bounded Xpectrum facts", async () => {
  const [row] = batch().listings;
  if (!row) throw Error("missing fixture");
  source.mockResolvedValueOnce({
    ...batch(),
    listings: Array.from({ length: 80 }, (_, i) => ({
      ...row,
      id: `jobicy:${i}`,
      url: `https://jobicy.com/jobs/${i}-example`,
      cohorts: [2027],
      details: {
        state: "read",
        closing: "date",
        date: "2016-10-01",
        open: false,
        conflict: false,
        findings: [
          {
            field: "degree",
            strength: "required",
            value: "PRIVATE",
            quote: "CONFIDENTIAL",
          },
        ],
      },
    })),
  });
  const { result } = (await (await call(query())).json()) as {
    result: Discovery;
  };
  expect(result.policyVersion).toBe("discovery-v2");
  expect(result.leads.every((l) => l.action === "expired")).toBe(true);
  expect(result.leads).toHaveLength(80);
  const payload = JSON.parse(String(invoke.mock.calls[0]?.[1].body)).variables
    .facts;
  expect(payload.length).toBeLessThanOrEqual(24000);
  expect(payload).not.toMatch(
    /PRIVATE|CONFIDENTIAL|https:|India|Secret Company|jobicy|sql|class-2027/,
  );
  expect(JSON.parse(payload).rows[0].checks).toBe(1);
});
test("cohort evidence supports likely, but authorization requirements require review", async () => {
  const [row] = batch().listings;
  if (!row) throw Error("missing fixture");
  const details = {
    state: "read",
    closing: "rolling",
    date: null,
    open: false,
    conflict: false,
    findings: [],
  } as const;
  source.mockResolvedValueOnce({
    ...batch(),
    listings: [
      { ...row, cohorts: [2027], details: { ...details, findings: [] } },
      {
        ...row,
        id: "jobicy:2",
        url: "https://jobicy.com/jobs/2-example",
        cohorts: [2027],
        details: {
          ...details,
          findings: [
            {
              field: "authorization",
              strength: "required",
              value: "visa",
              quote: "visa required",
            },
          ],
        },
      },
    ],
  });
  const { result } = (await (await call(query())).json()) as {
    result: Discovery;
  };
  expect(result.leads.map((l) => l.action)).toEqual(["likely", "review"]);
  expect(result.leads[1]?.reasons.join(" ")).toContain("work authorization");
});
test.each([null, 120, 0])(
  "handle legacy cached rows without bypassing provider backoff %s",
  async (retryAfter) => {
    const old = batch();
    old.retryAfter = retryAfter || null;
    if (retryAfter === 0) old.pageFailure = "failed";
    for (const row of old.listings) {
      if (retryAfter === null) delete row.details;
      else row.cohorts = [2027];
    }
    await db
      .prepare(
        "INSERT INTO discovery_sources(source,scope,lease,until_ms,batch) VALUES('jobicy','india','v1',?,?)",
      )
      .bind(Date.now() + 100000, JSON.stringify(old))
      .run();
    const { result } = (await (await call(query())).json()) as {
      result: Discovery;
    };
    expect(result.leads[0]?.details?.state).toBe(
      retryAfter !== null ? "missing" : "read",
    );
    expect(source).toHaveBeenCalledTimes(
      retryAfter !== null ? sources.length - 1 : sources.length,
    );
  },
);

test("an unavailable upgrade retains usable legacy rows without trusting their evidence", async () => {
  const old = batch();
  await db
    .prepare(
      "INSERT INTO discovery_sources(source,scope,lease,until_ms,batch) VALUES('jobicy','india','old',?,?)",
    )
    .bind(Date.now() + 90000, JSON.stringify(old))
    .run();
  source.mockRejectedValueOnce(new Error("unavailable"));
  const { result } = (await (await call(query())).json()) as {
    result: Discovery;
  };
  expect(result.leads[0]?.details?.state).toBe("missing");
  expect(result.coverage[0]).toMatchObject({
    refreshFailure: "failed",
    pagesRead: 0,
  });
  expect(result.coverage[0]?.pageFailure).toBeUndefined();
  expect(result.status).toBe("partial");
});
test("skip paid dispatch if the employer cutoff will expire during the call", async () => {
  const data = batch();
  for (const row of data.listings)
    row.deadline = new Date(Date.now() + 5000).toISOString();
  source.mockResolvedValueOnce(data);
  expect((await call(query())).status).toBe(410);
  expect(invoke).not.toHaveBeenCalled();
});
test("an uncertain past date does not expire the entire response", async () => {
  const data = batch();
  for (const row of data.listings) {
    row.deadline = new Date(Date.now() - 5000).toISOString();
    if (row.details) {
      row.details.closing = "instant";
      row.details.conflict = true;
    }
  }
  source.mockResolvedValueOnce(data);
  const { result } = (await (await call(query())).json()) as {
    result: Discovery;
  };
  expect(result.leads[0]?.action).toBe("review");
  expect(expires(result)).toBe(Date.parse(result.validUntil));
});

test("defer only imminent cutoffs when another lead can be screened", async () => {
  const data = batch();
  const row = data.listings[0];
  if (!row) throw Error("missing fixture");
  data.listings.push({
    ...row,
    id: "jobicy:2",
    deadline: new Date(Date.now() + 5000).toISOString(),
  });
  source.mockResolvedValueOnce(data);
  const { result } = (await (await call(query())).json()) as {
    result: Discovery;
  };
  expect(result.leads.map((row) => row.id)).toEqual(["jobicy:1"]);
  expect(result.coverage[0]?.expiring).toBe(1);
  expect(invoke).toHaveBeenCalledOnce();
});

test("only one caller wins the last pilot reservation, including when the result is lost", async () => {
  const { limit, reserve, enabled } = await import(
    "../../src/discovery/fit/ledger"
  );
  const now = Date.now();
  expect(enabled(undefined)).toBe(false);
  expect(enabled(`${now}/300`)).toBe(false);
  expect(enabled(`${now}/984`, now + 12 * 3600000)).toBe(false);
  expect(enabled(`${now}/984`)).toBe(true);

  const claims = await Promise.all(
    Array.from({ length: limit + 4 }, (_, i) =>
      reserve(db, String(i), "india", "stamp", "jobicy:1", now + 60000),
    ),
  );
  expect(claims.filter(Boolean)).toHaveLength(limit);
  expect(
    await reserve(db, "0", "india", "stamp", "jobicy:1", now + 60000),
  ).toBeNull();
});
test("AI dispatch accepts owned Jobicy IDs only and a one-use ticket never transmits a profile", async () => {
  const { remember } = await import("../../src/discovery/fit/passages");
  const data = batch();
  const row = data.listings[0];
  if (!row) throw Error();
  const text = "Private text here. Python preferred.";
  remember(row, text);
  source.mockResolvedValueOnce(data);
  const queryData = query();
  const initial = await (await call(queryData)).text();
  expect(initial).not.toContain("Private text");
  const credentials = {
    ...env,
    FIT_API_KEY: "graph",
    MODEL_API_KEY: "meta",
    FIT_GRANT: `${Date.now()}/984`,
  };
  const url = `https://example.com/api/discovery/fit/${queryData.requestId}`;
  const send = (input?: object, session: string = owner) => {
    const body = JSON.stringify(input);
    return worker.fetch(
      new Request(url, {
        method: body ? "POST" : "GET",
        headers: {
          authorization: `Bearer ${token}`,
          "x-sprout-session": session,
          "content-type": "application/json",
          "content-length": String(body?.length ?? 0),
        },
        body: body ?? null,
      }),
      credentials,
    );
  };
  const entry = { id: "jobicy:1" };
  expect((await send(entry, crypto.randomUUID())).status).toBe(404);
  expect((await send({ id: "himalayas:7" })).status).toBe(400);
  expect((await send({ ...entry, description: "user supplied" })).status).toBe(
    400,
  );
  expect(await (await send()).json()).toMatchObject({
    options: { "jobicy:1": null },
  });
  const model = vi.fn();
  const graph = vi.fn();
  const replay: number[] = [];
  vi.stubGlobal("fetch", async (path: string, options: RequestInit) => {
    const body = String(options.body);
    if (path === "https://cloud.xpectrum.dev/v1/runs") {
      graph();
      expect(body).not.toContain("Private text");
      const ticket = JSON.parse(body).variables.ticket;
      for (let i = 0; i < 2; i++)
        replay.push(
          (
            await worker.fetch(
              new Request("https://example.com/api/discovery/muse", {
                method: "POST",
                headers: { "content-length": "36" },
                body: ticket,
              }),
              credentials,
            )
          ).status,
        );
      return Response.json({ status: "succeeded", id: crypto.randomUUID() });
    }
    model();
    expect(path).toBe("https://api.meta.ai/v1/chat/completions");
    expect(JSON.parse(body).messages[1].content).toBe(text);
    return Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: {
            content: JSON.stringify({
              facts: [
                {
                  kind: "skill",
                  level: "preferred",
                  value: "Python",
                  quote: "Python preferred.",
                },
              ],
            }),
          },
        },
      ],
    });
  });
  await db
    .prepare("UPDATE discovery_sources SET until_ms=? WHERE source='jobicy'")
    .bind(Date.now() + 6000)
    .run();
  expect(await (await send()).json()).toMatchObject({
    ready: false,
    options: {},
  });
  expect((await send(entry)).status).toBe(410);
  expect(graph).not.toHaveBeenCalled();
  await db
    .prepare("UPDATE discovery_sources SET until_ms=? WHERE source='jobicy'")
    .bind(Date.now() + 100000)
    .run();
  const responses = await Promise.all([send(entry), send(entry)]);
  expect(responses.map((r) => r.status)).toContain(200);
  expect(replay).toEqual([200, 404]);
  expect(await (await send(entry)).json()).toMatchObject({
    facts: [{ value: "Python" }],
  });
  expect((await send()).status).toBe(200);
  expect(model).toHaveBeenCalledOnce();
  await db.prepare("DELETE FROM discovery_sources").run();
  expect(await (await send()).json()).toMatchObject({
    options: { "jobicy:1": { facts: [{ value: "Python" }] } },
  });
  await db.prepare("UPDATE discovery_fit SET until_ms=0").run();
  await send();
  expect(await db.prepare("SELECT result FROM discovery_fit").first()).toEqual({
    result: null,
  });
  expect(graph).toHaveBeenCalledOnce();
});

test("board cooldown keeps safe prior links separate from evaluation and paid inputs", async () => {
  const now = Date.now();
  const checkedAt = new Date(now - 7200000).toISOString();
  const prior = {
    ...batch(),
    source: "himalayas",
    checkedAt,
    extractor: 4,
    retryAfter: 3600,
    listings: ["valid", "expired", "unsafe", "closing"].map((id) => ({
      ...batch().listings[0],
      source: "himalayas",
      id: `himalayas:${id}`,
      title: `Archive ${id}`,
      url:
        id === "unsafe"
          ? "https://example.com"
          : `https://himalayas.app/companies/example/jobs/${id}`,
      expiresAt: new Date(
        now + (id === "expired" ? -1000 : id === "closing" ? 30000 : 7200000),
      ).toISOString(),
    })),
  };
  await db
    .prepare(
      "INSERT INTO discovery_sources(source,scope,lease,until_ms,batch) VALUES ('himalayas','india','locked',?,?)",
    )
    .bind(now + 3600000, JSON.stringify(prior))
    .run();
  const q = query();
  const { result } = (await (await call(q)).json()) as { result: Discovery };
  expect(result.leads).toHaveLength(1);
  expect(result.previous).toEqual({
    checkedAt,
    items: [
      {
        company: "Secret Company",
        location: "India",
        title: "Archive valid",
        url: prior.listings[0]?.url,
        expiresAt: prior.listings[0]?.expiresAt,
      },
    ],
  });
  expect(JSON.stringify(invoke.mock.calls)).not.toContain("Archive valid");
  expect(source).toHaveBeenCalledTimes(sources.length - 1);
  expect(await (await call(q.requestId)).json()).toEqual({ result });
  prior.checkedAt = new Date(now - 86400001).toISOString();
  await db
    .prepare("UPDATE discovery_sources SET batch=? WHERE source='himalayas'")
    .bind(JSON.stringify(prior))
    .run();
  expect(await (await call(query())).text()).not.toContain("Archive valid");
});

test("demo searches reopen in one session only", async () => {
  const q = query();
  const demo = (path: string, session = owner) => {
    const body = JSON.stringify(q);
    const get = path.endsWith(q.requestId);
    return worker.fetch(
      new Request(`https://example.org/api/discovery/${path}`, {
        method: get ? "GET" : "POST",
        headers: {
          "x-sprout-access": "demo",
          "x-sprout-session": session,
          "content-type": "application/json",
          "content-length": String(get ? 0 : body.length),
        },
        body: get ? null : body,
      }),
      { ...env, PUBLIC_DEMO: "true" },
    );
  };
  expect((await demo("runs")).status).toBe(200);
  const path = `runs/${q.requestId}`;
  expect((await demo(path, crypto.randomUUID())).status).toBe(404);
  expect((await call(q.requestId)).status).toBe(404);
  expect((await demo("muse")).status).toBe(503);
  expect((await demo(path)).status).toBe(200);
  expect((await demo("runs")).status).toBe(200);

  expect(invoke).toHaveBeenCalledTimes(1);
});

test.each([2026, 2027, 2028, 2029, 2030, 2031, 2032])(
  "discovery checks the requested class of %i, including comparisons outside the original mask",
  async (year) => {
    const [row] = batch().listings;
    if (!row) throw Error();
    const details = {
      state: "read",
      closing: "rolling",
      date: null,
      open: false,
      conflict: false,
      findings: [],
    } as const;
    source.mockResolvedValueOnce({
      ...batch(),
      listings: [
        { ...row, cohorts: [year], details: { ...details, findings: [] } },
        {
          ...row,
          id: "jobicy:2",
          url: "https://jobicy.com/jobs/2-example",
          cohorts: [year + 1],
          details: { ...details, findings: [] },
        },
      ],
    });
    const { result } = (await (
      await call({ ...query(), profileId: `class-${year}` })
    ).json()) as { result: Discovery };
    expect(result.leads.map((l) => l.action)).toEqual(["likely", "excluded"]);
  },
);
