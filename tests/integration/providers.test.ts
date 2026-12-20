import { afterEach, expect, test, vi } from "vitest";
import { fetchSource } from "../../src/discovery/providers";
import { safeLink } from "../../src/discovery/providers/links";

const job = {
  id: 7,
  url: "https://jobicy.com/jobs/7-test",
  jobTitle: "Junior SQL Developer",
  companyName: "Example &amp; Co",
  jobGeo: "APAC",
  jobTypeSlugs: ["full-time"],
  jobLevelSlugs: ["junior"],
  pubDate: "2026-10-31T15:00:00+05:30",
  expiryDate: null,
  jobDescription: "<img src='private'> Python",
};
const guid = "https://himalayas.app/companies/example/jobs/test";
const post = {
  guid,
  applicationLink: `${guid}?utm_source=api`,
  title: "Platform Intern",
  companyName: "Example",
  locationRestrictions: ["India"],
  timezoneRestrictions: [5.5],
  employmentType: "Intern",
  seniority: ["Entry-level"],
  categories: ["TypeScript", "Python", "NoSQL"],
  pubDate: 1767225600,
  expiryDate: 1798761600,
  description: "<script>SQL</script>",
};
const signal = new AbortController().signal;
function pages(
  first: unknown,
  second: unknown = { jobs: [] },
  ...extra: unknown[]
) {
  const responses = [first, second, ...extra];
  const request = vi.fn(async (_input: URL | string, _init: RequestInit) => {
    const body = responses.shift() ?? { jobs: [] };
    return body instanceof Response ? body : Response.json(body);
  });
  vi.stubGlobal("fetch", request);
  return request;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
test("Jobicy also searches for internships and never assumes APAC proves India eligibility", async () => {
  const internship = {
    ...job,
    id: 8,
    url: "https://jobicy.com/jobs/8-example",
    jobGeo: "India",
    jobLevelSlugs: [],
    jobTypeSlugs: ["internship"],
  };
  const request = pages(
    { jobs: [job], hasMore: true, nextCursor: null },
    { jobs: [internship] },
  );
  const result = await fetchSource("jobicy", "india", signal);
  expect(result).toMatchObject({
    status: "ok",
    truncated: true,
    rejected: 0,
    listings: [
      {
        id: "jobicy:7",
        company: "Example & Co",
        publishedAt: "2026-10-31T09:30:00.000Z",
        region: "unknown",
        skills: ["sql"],
        role: "junior",
        cohorts: null,
        deadline: null,
      },
      { role: "internship", region: "yes" },
    ],
  });
  expect(JSON.stringify(result)).not.toContain("private");
  expect(request).toHaveBeenCalledTimes(2);
  for (const [input, init] of request.mock.calls) {
    const url = new URL(input);
    expect(url.origin + url.pathname).toBe("https://jobicy.com/api/jobs");
    expect(url.searchParams.get("geo")).toBe("india,anywhere");
    expect(url.searchParams.get("count")).toBe("20");
    expect(init.redirect).toBe("error");
    expect(init.signal).toBeDefined();
  }
  expect(
    new URL(String(request.mock.calls[1]?.[0])).searchParams.get("type"),
  ).toBe("internship");
});
test("Himalayas uses seconds and unchanged links, one identity despite overlapping filters", async () => {
  const request = pages(
    { jobs: [post], totalCount: 500 },
    { jobs: [post] },
    { jobs: [] },
  );
  const result = await fetchSource("himalayas", "india", signal);
  expect(result).toMatchObject({
    status: "ok",
    truncated: true,
    rejected: 0,
    overlaps: 1,
    listings: [
      {
        id: expect.stringMatching(/^himalayas:[a-f0-9]{32}$/),
        url: post.applicationLink,
        publishedAt: "2026-01-01T00:00:00.000Z",
        expiresAt: "2027-01-01T00:00:00.000Z",
        region: "yes",
        role: "internship",
        skills: ["typescript", "python"],
        deadline: null,
        cohorts: null,
      },
    ],
  });
  expect(
    new URL(String(request.mock.calls[0]?.[0])).searchParams.get("country"),
  ).toBe("IN");
  expect(
    new URL(String(request.mock.calls[1]?.[0])).searchParams.get(
      "employment_type",
    ),
  ).toBe("Intern");
});
test.each([
  ["india", [], [0], "no"],
  ["india", ["France"], [], "no"],
  ["india", [], [], "yes"],
  ["worldwide", ["India"], [], "no"],
  ["worldwide", [], [5.5], "no"],
  ["worldwide", [], [], "yes"],
] as const)(
  "region for %s %j %j",
  async (scope, locationRestrictions, timezoneRestrictions, region) => {
    pages({ jobs: [{ ...post, locationRestrictions, timezoneRestrictions }] });
    expect(
      (await fetchSource("himalayas", scope, signal)).listings[0]?.region,
    ).toBe(region);
  },
);
test("malformed rows and ambiguous source identities never become displayable jobs", async () => {
  const bad = [
    { jobTitle: "<img src=x>" },
    { pubDate: "2026-02-30T00:00:00Z" },
    { expiryDate: "2026-02-01" },
    { jobLevelSlugs: ["senior"] },
    { url: "https://jobicy.com/jobs/8-test" },
    { companyName: "a\u202eb" },
  ];
  pages({ jobs: bad.map((v) => ({ ...job, ...v })) });
  expect(await fetchSource("jobicy", "india", signal)).toMatchObject({
    status: "rejected",
    rejected: bad.length,
    listings: [],
  });
  pages({
    jobs: [
      post,
      { ...post, companyName: "Changed" },
      { ...post, applicationLink: `${guid}-other` },
      { ...post, pubDate: 1767225600000 },
    ],
  });
  expect(await fetchSource("himalayas", "india", signal)).toMatchObject({
    status: "rejected",
    rejected: 4,
    listings: [],
  });
});
test("reject unsafe URLs, alternate hosts, redirects and unexpected provider paths", () => {
  for (const value of [
    `${guid}/apply`,
    `${guid}?next=https://other.example`,
    `${guid}#x`,
    guid.replace("app", "app.example"),
    guid.replace("https:", "http:"),
    guid.replace("example", ".."),
    guid.replace("himalayas", "user@himalayas"),
  ])
    expect(safeLink("himalayas", value)).toBe(false);
  for (const value of [
    `${job.url}?token=x`,
    `${job.url}\n`,
    job.url.replace("jobicy", "jobicy.example"),
    job.url.replace("jobs/", "jobs/../"),
  ])
    expect(safeLink("jobicy", value)).toBe(false);
  expect(safeLink("jobicy", job.url)).toBe(true);
  expect(safeLink("himalayas", post.applicationLink)).toBe(true);
});
test("valid empty, broken envelope, HTTP failure and byte overflow stay distinct", async () => {
  for (const [body, status] of [
    [{ jobs: [] }, "empty"],
    [{ jobs: null }, "rejected"],
    [new Response("bad", { status: 503 }), "failed"],
    [
      new Response("bad", { headers: { "content-type": "application/json" } }),
      "rejected",
    ],
    [{ jobs: [], extra: "a".repeat(1100000) }, "rejected"],
  ] as const) {
    pages(body);
    expect((await fetchSource("jobicy", "india", signal)).status).toBe(status);
  }
});
test.each([
  ["45", 45],
  ["Tue, 01 Jan 2030 00:00:30 GMT", 30],
  ["invalid", 60],
] as const)(
  "throttling %s stops before next request",
  async (value, seconds) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2030-01-01"));
    const request = pages(
      new Response(null, { status: 429, headers: { "retry-after": value } }),
    );
    expect(await fetchSource("himalayas", "india", signal)).toMatchObject({
      status: "throttled",
      retryAfter: seconds,
      listings: [],
    });
    expect(request).toHaveBeenCalledOnce();
  },
);
test("capped responses do not fetch additional pages or expose over 40 rows", async () => {
  const jobs = Array.from({ length: 80 }, (_, i) => ({
    ...job,
    id: i + 1,
    url: `https://jobicy.com/jobs/${i + 1}-test`,
  }));
  const request = pages({ jobs: jobs.slice(0, 40) }, { jobs: jobs.slice(40) });
  const data = await fetchSource("jobicy", "worldwide", signal);
  expect(data.truncated).toBe(true);
  expect(data.listings).toHaveLength(40);
  expect(request).toHaveBeenCalledTimes(2);
});
test("already aborted request makes no calls", async () => {
  const request = pages({ jobs: [] });
  const data = await fetchSource("jobicy", "india", AbortSignal.abort());
  expect(request).not.toHaveBeenCalled();
  expect(data.status).toBe("failed");
});
test.each([429, 503])(
  "second request HTTP %i retains useful results and server backoff",
  async (status) => {
    pages(
      { jobs: [job] },
      new Response(null, { status, headers: { "retry-after": "85" } }),
    );
    expect(await fetchSource("jobicy", "india", signal)).toMatchObject({
      status: "ok",
      truncated: true,
      internshipFailure: status === 429 ? "throttled" : "failed",
      retryAfter: 85,
      listings: [{ id: "jobicy:7" }],
    });
  },
);
test("full Jobicy pages are bounded even without pagination metadata", async () => {
  pages({ jobs: Array(20).fill(job) }, { jobs: [] });
  expect((await fetchSource("jobicy", "india", signal)).truncated).toBe(true);
});
test("an empty early-career page still counts when internships fail", async () => {
  pages({ jobs: [] }, new Response(null, { status: 503 }));
  expect(await fetchSource("jobicy", "india", signal)).toMatchObject({
    status: "empty",
    internshipFailure: "failed",
    listings: [],
  });
});
test("Himalayas follows short pages until empty and preserves source identities", async () => {
  const extra = {
    ...post,
    guid: `${guid}-more`,
    applicationLink: `${guid}-more`,
  };
  const request = pages(
    { jobs: [post] },
    { jobs: [post] },
    { jobs: [post, extra], totalCount: 50 },
    { jobs: [] },
  );
  const result = await fetchSource("himalayas", "india", signal);
  expect(
    request.mock.calls.map(([url]) => new URL(url).searchParams.get("page")),
  ).toEqual([null, null, "2", "2", "3"]);
  expect(result).toMatchObject({ overlaps: 2, truncated: true, pagesRead: 5 });
  expect(result.listings.map((l) => l.url)).toEqual([
    post.applicationLink,
    extra.applicationLink,
  ]);
});
test("Jobicy cursor is a literal parameter, never a destination or extra filter", async () => {
  const cursor = "https://example.org/?foo=1&geo=other";
  const request = pages(
    { jobs: [job], nextCursor: cursor },
    { jobs: [] },
    { jobs: [job], nextCursor: "third" },
  );
  const result = await fetchSource("jobicy", "india", signal);
  expect(request).toHaveBeenCalledTimes(3);
  const url = new URL(String(request.mock.calls[2]?.[0]));
  expect(url.origin).toBe("https://jobicy.com");
  expect(url.searchParams.get("cursor")).toBe(cursor);
  expect(url.searchParams.getAll("geo")).toEqual(["india,anywhere"]);
  expect(result).toMatchObject({ truncated: true, overlaps: 1, pagesRead: 3 });
});
test("a throttled second page preserves both first pages and stops further requests", async () => {
  const request = pages(
    { jobs: [post] },
    { jobs: [post] },
    new Response(null, { status: 429, headers: { "Retry-After": "180" } }),
  );
  expect(await fetchSource("himalayas", "india", signal)).toMatchObject({
    status: "ok",
    pagesRead: 2,
    pageFailure: "throttled",
    retryAfter: 180,
    listings: [{ title: post.title }],
  });
  expect(request).toHaveBeenCalledTimes(3);
});
test("Jobicy description supplies an explicit cohort and skills without retaining the entire listing", async () => {
  pages({
    jobs: [
      {
        ...job,
        jobDescription:
          "<p>Expected graduation in 2026 or 2027.</p><p>Python is preferred.</p><p>Discard this unrelated boilerplate.</p>",
      },
    ],
  });
  const result = await fetchSource("jobicy", "india", signal);
  expect(result.listings[0]?.cohorts).toEqual([2026, 2027]);
  expect(result.listings[0]?.skills).toEqual(["sql", "python"]);
  expect(JSON.stringify(result)).not.toContain("boilerplate");
});
test("Himalayas supplies date-only evidence independently of its board expiry", async () => {
  pages({
    jobs: [{ ...post, description: "<h2>Deadline: 1 October 2016</h2>" }],
  });
  expect(
    (await fetchSource("himalayas", "india", signal)).listings[0],
  ).toMatchObject({
    deadline: null,
    details: { closing: "date", date: "2016-10-01" },
  });
});
test("only Jobicy can provide a private model passage without adding it to listing JSON", async () => {
  const { inputs } = await import("../../src/discovery/fit/passages");
  pages({
    jobs: [
      {
        ...job,
        jobDescription:
          "<p>Unusual sentence. demo@example.com +1 (555) 555-1234</p>",
      },
    ],
  });
  const result = await fetchSource("jobicy", "india", signal);
  expect(JSON.stringify(result)).not.toContain("Unusual sentence");
  expect(inputs(result.listings)["jobicy:7"]?.text).toBe(
    "Unusual sentence. [redacted] [redacted]",
  );
});

function numberedJob(id: number) {
  return { ...job, id, url: `https://jobicy.com/jobs/${id}-test` };
}

test("Jobicy follows independent cursors for four rounds and shares a single deadline", async () => {
  const replies = Array.from({ length: 8 }, (_, i) => ({
    jobs: [numberedJob(i + 1)],
    nextCursor: String(Math.floor(i / 2) + 2),
  }));
  const request = pages(replies[0], replies[1], ...replies.slice(2));
  const result = await fetchSource("jobicy", "india", signal);
  expect(
    request.mock.calls.map(([url]) => new URL(url).searchParams.get("cursor")),
  ).toEqual([null, null, "2", "2", "3", "3", "4", "4"]);
  expect(new Set(request.mock.calls.map(([, init]) => init.signal)).size).toBe(
    1,
  );
  expect(result).toMatchObject({ truncated: true, pagesRead: 8 });
  expect(result.listings).toHaveLength(8);
});

test("Jobicy detects a cursor cycle even as rows change", async () => {
  const request = pages(
    { jobs: [numberedJob(1)], nextCursor: "a" },
    { jobs: [] },
    { jobs: [numberedJob(2)], nextCursor: "b" },
    { jobs: [numberedJob(3)], nextCursor: "a" },
  );
  const result = await fetchSource("jobicy", "india", signal);
  expect(request).toHaveBeenCalledTimes(4);
  expect(result).toMatchObject({ pagesRead: 4, truncated: true });
  expect(result.listings).toHaveLength(3);
});

test("Himalayas caps each filter independently and stops a repeated page", async () => {
  const page = (n: number) => ({
    jobs: [{ ...post, guid: guid + n, applicationLink: guid + n }],
  });
  const request = pages(page(1), page(1), page(2), page(1), page(3), page(4));
  const result = await fetchSource("himalayas", "india", signal);
  expect(
    request.mock.calls.map(([url]) => new URL(url).searchParams.get("page")),
  ).toEqual([null, null, "2", "2", "3", "4"]);
  expect(result).toMatchObject({ truncated: true, overlaps: 2, pagesRead: 6 });
  expect(result.listings).toHaveLength(4);
});

test("later rate limits preserve screened pages and stop every filter", async () => {
  const request = pages(
    { jobs: [numberedJob(1)], nextCursor: "a" },
    { jobs: [numberedJob(2)], nextCursor: "b" },
    { jobs: [numberedJob(3)], nextCursor: "c" },
    { jobs: [numberedJob(4)], nextCursor: "d" },
    new Response(null, { status: 429, headers: { "Retry-After": "90" } }),
  );
  const result = await fetchSource("jobicy", "india", signal);
  expect(result).toMatchObject({
    status: "ok",
    truncated: true,
    pagesRead: 4,
    pageFailure: "throttled",
    retryAfter: 90,
  });
  expect(request).toHaveBeenCalledTimes(5);
});
