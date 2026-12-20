import { afterEach, expect, test, vi } from "vitest";
import { fetchSource } from "../../src/discovery/providers";

afterEach(() => {
  vi.unstubAllGlobals();
});
const id = "811d4537-ade2-43fa-83c5-e2d07839b402";
const date = "2026-11-02T11:40:31-05:00";
const greenhouse = {
  id: 42,
  title: "Graduate Engineer",
  location: { name: "Home based - Worldwide" },
  absolute_url: "https://job-boards.greenhouse.io/canonical/jobs/42",
  updated_at: date,
};
const ashby = {
  id,
  title: "Software Engineer",
  employmentType: "Intern",
  location: "India",
  publishedAt: date,
  isListed: true,
  jobUrl: `https://jobs.ashbyhq.com/sarvam/${id}`,
  descriptionPlain: "Required skills: Python.",
};
const lever = {
  id,
  text: "SQL Intern",
  categories: { location: "Bengaluru" },
  createdAt: Date.parse(date),
  hostedUrl: `https://jobs.lever.co/fampay/${id}`,
};
const signal = new AbortController().signal;
function respond(body: unknown) {
  const request = vi.fn(async () =>
    body instanceof Response ? body : Response.json(body),
  );
  vi.stubGlobal("fetch", request);
  return request;
}

for (const [source, url, body, company, role] of [
  [
    "greenhouse",
    "https://boards-api.greenhouse.io/v1/boards/canonical/jobs",
    { jobs: [greenhouse] },
    "Canonical",
    "entry-level",
  ],
  [
    "ashby",
    "https://api.ashbyhq.com/posting-api/job-board/sarvam",
    { jobs: [ashby] },
    "Sarvam",
    "internship",
  ],
  [
    "lever",
    "https://api.lever.co/v0/postings/fampay?mode=json",
    [lever],
    "FamPay",
    "internship",
  ],
] as const) {
  test(`${source} reads the employer's public feed`, async () => {
    const request = respond(body);
    const batch = await fetchSource(source, "india", signal);
    expect(request).toHaveBeenCalledWith(
      url,
      expect.objectContaining({ redirect: "error" }),
    );
    expect(request).toHaveBeenCalledOnce();
    expect(batch).toMatchObject({
      source,
      status: "ok",
      pagesRead: 1,
      rejected: 0,
      listings: [
        {
          id: expect.stringMatching(new RegExp(`^${source}:`)),
          company,
          role,
          region: "yes",
          publishedAt: new Date(date).toISOString(),
          cohorts: null,
          deadline: null,
        },
      ],
    });
  });
}
test("Greenhouse scans past unrelated openings and reports only scoped early careers", async () => {
  const unrelated = Array.from({ length: 25 }, (_, i) => ({
    ...greenhouse,
    id: i + 1,
    absolute_url: greenhouse.absolute_url.replace(/42$/, String(i + 1)),
    title: "Senior Software Engineer",
  }));
  respond({ jobs: [...unrelated, greenhouse] });
  expect(await fetchSource("greenhouse", "worldwide", signal)).toMatchObject({
    status: "ok",
    rejected: 0,
    listings: [{ url: greenhouse.absolute_url, region: "yes", cohorts: null }],
  });
});

test("Ashby excludes unlisted, senior and geographically unrelated roles", async () => {
  respond({
    jobs: [
      { ...ashby, isListed: false },
      { ...ashby, employmentType: "FullTime", title: "Senior Engineer" },
      { ...ashby, location: "Indiana, USA" },
    ],
  });
  expect(await fetchSource("ashby", "india", signal)).toMatchObject({
    status: "empty",
    rejected: 0,
    listings: [],
  });
});

test("India-only and location-free remote roles cannot establish worldwide eligibility", async () => {
  respond([
    lever,
    { ...lever, categories: { location: "Remote" }, workplaceType: "remote" },
  ]);
  const result = await fetchSource("lever", "worldwide", signal);
  expect(result).toMatchObject({ rejected: 0, pagesRead: 1 });
  expect(
    result.listings.some(
      (r) => r.region === "yes" || r.location === "Bengaluru",
    ),
  ).toBe(false);
});

test("Ashby extracts only explicit cohort and skill evidence", async () => {
  respond({
    jobs: [
      { ...ashby, descriptionPlain: "Class of 2027. Required skills: Python." },
    ],
  });
  expect(await fetchSource("ashby", "india", signal)).toMatchObject({
    listings: [
      {
        cohorts: [2027],
        skills: ["python"],
        deadline: null,
        details: { state: "read" },
      },
    ],
  });
});

test("Greenhouse rejects malformed dates, unsafe titles and mismatched listing links", async () => {
  respond({
    jobs: [
      { ...greenhouse, updated_at: "2026-02-30T12:00:00Z" },
      { ...greenhouse, title: "Junior <script>bad</script>" },
      { ...greenhouse, id: 43 },
      {
        ...greenhouse,
        absolute_url: greenhouse.absolute_url.replace("canonical", "other"),
      },
      {
        ...greenhouse,
        absolute_url: greenhouse.absolute_url.replace(
          ".io",
          ".io.evil.invalid",
        ),
      },
    ],
  });
  expect(await fetchSource("greenhouse", "india", signal)).toMatchObject({
    status: "rejected",
    rejected: 5,
    listings: [],
  });
});

test("Lever rejects invalid timestamps and links outside the configured board or posting", async () => {
  respond([
    { ...lever, createdAt: 1e18 },
    { ...lever, hostedUrl: lever.hostedUrl.replace("fampay", "other") },
    {
      ...lever,
      hostedUrl: lever.hostedUrl.replace(
        id,
        "811d4537-ade2-43fa-83c5-e2d07839b401",
      ),
    },
    { ...lever, hostedUrl: lever.hostedUrl.replace("https", "http") },
  ]);
  expect(await fetchSource("lever", "india", signal)).toMatchObject({
    status: "rejected",
    rejected: 4,
    listings: [],
  });
});

test("Ashby rejects wrong tenant, posting and host", async () => {
  respond({
    jobs: [
      { ...ashby, jobUrl: ashby.jobUrl.replace("sarvam", "other") },
      { ...ashby, id: "811d4537-ade2-43fa-83c5-e2d07839b401" },
      { ...ashby, jobUrl: ashby.jobUrl.replace(".com", ".com.evil.invalid") },
    ],
  });
  expect(await fetchSource("ashby", "india", signal)).toMatchObject({
    status: "rejected",
    rejected: 3,
    listings: [],
  });
});

test("Lever collapses repeated postings but rejects conflicting titles", async () => {
  respond([lever, lever]);
  expect(await fetchSource("lever", "india", signal)).toMatchObject({
    status: "ok",
    overlaps: 1,
    rejected: 0,
    listings: [{ url: lever.hostedUrl, skills: ["sql"] }],
  });
  respond([lever, { ...lever, text: "Python Intern" }]);
  expect(await fetchSource("lever", "india", signal)).toMatchObject({
    status: "rejected",
    rejected: 2,
    listings: [],
  });
});

test("Lever rejects a jobs envelope instead of accepting the wrong API shape", async () => {
  respond({ jobs: [lever] });
  expect(await fetchSource("lever", "india", signal)).toMatchObject({
    status: "rejected",
    pagesRead: 0,
    listings: [],
  });
});

test("Ashby throttling preserves backoff and stops immediately", async () => {
  const request = respond(
    new Response(null, { status: 429, headers: { "Retry-After": "180" } }),
  );
  expect(await fetchSource("ashby", "india", signal)).toMatchObject({
    status: "throttled",
    retryAfter: 180,
    pagesRead: 0,
    listings: [],
  });
  expect(request).toHaveBeenCalledOnce();
});

test("Greenhouse rejects oversized responses before consuming the body", async () => {
  respond(
    new Response(JSON.stringify({ jobs: [greenhouse] }), {
      headers: {
        "content-type": "application/json",
        "content-length": "1000001",
      },
    }),
  );
  expect(await fetchSource("greenhouse", "india", signal)).toMatchObject({
    status: "rejected",
    pagesRead: 0,
    listings: [],
  });
});

test("Lever combines commitment, list requirements and closing text without exposing descriptions", async () => {
  respond([
    {
      ...lever,
      text: "Backend Engineer",
      categories: { location: "Mumbai, India", commitment: "Internship" },
      descriptionPlain: "Private introduction.",
      lists: [
        {
          text: "Qualifications",
          content: "<li>Class of 2028.</li><li>Required skills: SQL.</li>",
        },
      ],
      additionalPlain: "Apply by 2027-02-28.",
    },
  ]);
  const result = await fetchSource("lever", "india", signal);
  expect(result.listings).toMatchObject([
    {
      role: "internship",
      skills: ["sql"],
      cohorts: [2028],
      deadline: null,
      details: { closing: "date", date: "2027-02-28" },
    },
  ]);
  expect(JSON.stringify(result)).not.toContain("Private introduction.");
});

test.each(["Remote except India", "Hyderabad, Pakistan"])(
  "does not approve India based on a word in %s",
  async (location) => {
    respond({ jobs: [{ ...ashby, location }] });
    expect(await fetchSource("ashby", "india", signal)).toMatchObject({
      status: "empty",
      listings: [],
      rejected: 0,
    });
  },
);
test("accepts explicitly India-scoped remote openings", async () => {
  respond({ jobs: [{ ...ashby, location: "Remote - India" }] });
  expect(await fetchSource("ashby", "india", signal)).toMatchObject({
    status: "ok",
    listings: [{ region: "yes" }],
  });
});
test("bounds work on a tiny but excessively long employer array", async () => {
  respond({ jobs: Array(1001).fill(null) });
  expect(await fetchSource("greenhouse", "india", signal)).toMatchObject({
    status: "rejected",
    pagesRead: 0,
  });
});

test("fetches the requested tenant and rejects a different configured employer", async () => {
  const request = respond({
    jobs: [
      {
        ...greenhouse,
        absolute_url: "https://job-boards.eu.greenhouse.io/groww/jobs/42",
      },
      greenhouse,
    ],
  });
  const result = await fetchSource("greenhouse", "india", signal, "groww");
  expect(request).toHaveBeenCalledWith(
    "https://boards-api.greenhouse.io/v1/boards/groww/jobs",
    expect.anything(),
  );
  expect(result).toMatchObject({
    rejected: 1,
    listings: [{ id: "greenhouse:groww:42", company: "Groww" }],
  });
});

test("one malformed record does not hide a healthy board with unrelated jobs", async () => {
  respond({ jobs: [{ ...greenhouse, title: "Senior Developer" }, null] });
  expect(await fetchSource("greenhouse", "india", signal)).toMatchObject({
    status: "empty",
    rejected: 1,
    listings: [],
  });
});
