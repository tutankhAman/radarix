import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import {
  type Discovery,
  type Lead,
  type Source,
  sources,
} from "../../src/discovery/contracts";

const path = "**/api/discovery/runs**";
const stamp = new Date().toISOString();
function lead(id: string, source: Source = "jobicy"): Lead {
  return {
    source,
    id: `${source}:${id}`,
    title: `Software intern ${id}`,
    company: "Example Works",
    location: "India",
    url:
      source === "jobicy"
        ? `https://jobicy.com/jobs/100-${id}`
        : `https://himalayas.app/companies/example/jobs/${id}?utm_source=original`,
    publishedAt: stamp,
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
    deadline: null,
    region: "yes",
    cohorts: null,
    skills: [],
    role: "internship",
    action: "review",
    reasons: [
      "Which graduation years can apply?",
      "When do applications close?",
    ],
    score: null,
    duplicateOf: null,
  };
}
function response(requestId: string, leads: Lead[]): Discovery {
  return {
    requestId,
    runId: crypto.randomUUID(),
    profileId: "class-2027",
    scope: "india",
    observedAt: stamp,
    validUntil: new Date(Date.now() + 1800000).toISOString(),
    policyVersion: "discovery-v1",
    status: "complete",
    coverage: sources.map((source) => ({
      source,
      checkedAt: stamp,
      status: leads.some((l) => l.source === source) ? "ok" : "empty",
      truncated: false,
      rejected: 0,
      retryAfter: null,
    })),
    leads,
    digest: "Review the organizer’s eligibility rules before applying.",
  };
}
async function visit(page: Page) {
  await page.goto("/discover");
  await expect(
    page.getByRole("button", { name: "Discover", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Operator token")).toHaveCount(0);
}
async function discover(page: Page) {
  await page.getByRole("button", { name: "Discover", exact: true }).click();
}
async function accessible(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => [
      v.id,
      v.nodes.map((n) => n.html),
    ]),
  ).toEqual([]);
}
test("intentional search, provider attribution, comparison and read-only history", async ({
  page,
}, info) => {
  const methods: string[] = [];
  const sessions = new Set<string>();
  let original = "",
    latest = "";
  const records = [
    lead("first"),
    { ...lead("second", "himalayas"), cohorts: [2027, 2028] },
    {
      ...lead("third", "greenhouse"),
      url: "https://job-boards.greenhouse.io/canonical/jobs/42",
    },
    {
      ...lead("fourth", "ashby"),
      url: "https://jobs.ashbyhq.com/sarvam/811d4537-ade2-43fa-83c5-e2d07839b402",
    },
    {
      ...lead("fifth", "lever"),
      url: "https://jobs.lever.co/fampay/811d4537-ade2-43fa-83c5-e2d07839b402",
    },
  ];
  await page.route(path, (route) => {
    const request = route.request();
    methods.push(request.method());
    expect(request.headers().authorization).toBeUndefined();
    expect(request.headers()["x-sprout-access"]).toBe("demo");
    const session = request.headers()["x-sprout-session"] ?? "";
    expect(session).toMatch(/^[a-f0-9-]{36}$/);
    sessions.add(session);
    if (request.method() === "GET") {
      expect(request.url()).toMatch(new RegExp(`/${latest}$`));
      return route.fulfill({
        json: {
          result: { ...response(latest, records), profileId: "class-2028" },
        },
      });
    }
    const body = request.postDataJSON();
    if (!original) {
      original = body.requestId;
      expect(body).toEqual({
        profileId: "class-2027",
        scope: "india",
        requestId: expect.any(String),
      });
    } else {
      latest = body.requestId;
      expect(latest).not.toBe(original);
      expect(body).toEqual({
        profileId: "class-2028",
        scope: "india",
        snapshotId: original,
        requestId: expect.any(String),
      });
    }
    return route.fulfill({
      json: {
        result: {
          ...response(body.requestId, records),
          profileId: body.profileId,
        },
      },
    });
  });
  await visit(page);
  expect(methods).toEqual([]);
  await accessible(page);
  await page.screenshot({
    path: info.outputPath("initial.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Discover", exact: true })
    .press("Enter");
  await expect(
    page.getByText("Software intern first", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Which graduation years can apply?").first(),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Jobicy", exact: true }),
  ).toHaveAttribute("href", "https://jobicy.com/");
  await expect(
    page.getByRole("link", { name: "Himalayas", exact: true }),
  ).toHaveAttribute("href", "https://himalayas.app/");
  for (const name of ["Greenhouse", "Ashby", "Lever"]) {
    await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
    await expect(
      page.locator("#coverage").getByText(name, { exact: true }),
    ).toBeVisible();
  }
  for (const item of records)
    await expect(page.locator(`a[href="${item.url}"]`)).toHaveAttribute(
      "rel",
      /noreferrer/,
    );
  await expect(
    page.getByText(/Application deadline unknown/i).first(),
  ).toBeVisible();
  await accessible(page);
  await page.screenshot({
    path: info.outputPath("unverified.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: /Compare.*2028/ }).click();
  await expect(
    page.getByRole("button", { name: /Compare.*2027/ }),
  ).toBeVisible();
  await expect(
    page.getByText("Same listings, same decisions for both classes."),
  ).toBeVisible();
  await page.reload();
  const saved = await page.evaluate(() =>
    JSON.stringify([sessionStorage, localStorage]),
  );
  expect(saved).not.toContain("Bearer ");
  expect(saved).not.toContain("Software intern");
  expect(saved).toContain(latest);
  await page.getByText("Search history · 2").click();
  await expect(page.getByText(/^Expires .*IST$/)).toHaveCount(2);
  await page.getByText("Search history · 2").click();
  expect(methods).toEqual(["POST", "POST"]);
  await page.getByRole("button", { name: "Open last search" }).click();
  await expect(
    page.getByText("Software intern first", { exact: true }),
  ).toBeVisible();
  expect(methods).toEqual(["POST", "POST", "GET"]);
  expect(sessions.size).toBe(1);
});
test("partial results distinguish checked, confirmed, excluded, duplicate and expired", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const mixed: Lead[] = [
    {
      ...lead("accepted"),
      action: "confirmed",
      cohorts: [2027],
      deadline: new Date(Date.now() + 10000000).toISOString(),
      score: 72,
      reasons: ["Class of 2027 is explicitly eligible."],
    },
    {
      ...lead("copy"),
      action: "duplicate",
      duplicateOf: "jobicy:accepted",
      reasons: ["The posting ID matches."],
    },
    {
      ...lead("closed"),
      action: "expired",
      reasons: ["The board listing has expired."],
    },
    {
      ...lead("restricted"),
      action: "excluded",
      reasons: ["Only the 2028 cohort qualifies."],
    },
    { ...lead("verify"), title: "Long".repeat(60) },
  ];
  await page.route(path, (route) => {
    const result = response(route.request().postDataJSON().requestId, mixed);
    result.status = "partial";
    result.coverage = result.coverage.map((s) =>
      s.source === "jobicy"
        ? {
            ...s,
            truncated: true,
            pagesRead: 8,
            omitted: 12,
            rejected: 1,
            expired: 3,
            overlaps: 2,
          }
        : s.source === "himalayas"
          ? { ...s, status: "throttled", retryAfter: 90 }
          : s,
    );
    return route.fulfill({ json: { result } });
  });
  await visit(page);
  await discover(page);
  await expect(
    page.getByText("Software intern accepted", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/90 seconds/)).toBeVisible();
  await expect(page.getByText(/Partial results/)).toBeVisible();
  await expect(page.getByText(/8 pages checked/)).toBeVisible();
  await expect(page.getByText(/12 outside the 80-listing limit/)).toBeVisible();
  await expect(page.getByText(/More listings may exist/)).toBeVisible();
  await expect(page.getByText("3 expired before screening")).toBeVisible();
  await expect(
    page.getByText("2 overlapping search hits removed"),
  ).toBeVisible();
  for (const name of ["Excluded", "Duplicates", "Expired"]) {
    await page.locator("summary").filter({ hasText: name }).click();
  }
  await expect(page.getByText(/Only the 2028 cohort qualifies/)).toBeVisible();
  await expect(page.getByText(/jobicy:accepted/).first()).toBeVisible();
  await expect(page.getByText(/The board listing has expired/)).toBeVisible();
  await accessible(page);
  await page.screenshot({ path: info.outputPath("mixed.png"), fullPage: true });
});
test("empty, outage and unsafe payload are distinct outcomes", async ({
  page,
}) => {
  let count = 0;
  await page.route(path, (route) => {
    count++;
    const result = response(route.request().postDataJSON().requestId, []);
    if (count === 2) {
      result.status = "unavailable";
      result.coverage = result.coverage.map((c) => ({
        ...c,
        status: "failed",
      }));
    }
    if (count === 3)
      result.leads = [
        { ...lead("bad"), url: "https://jobicy.com.bad.invalid/jobs/100-bad" },
      ];
    return route.fulfill({ json: { result } });
  });
  await visit(page);
  await discover(page);
  await expect(
    page.getByRole("heading", { name: "No listings returned", exact: true }),
  ).toBeVisible();
  await discover(page);
  await expect(
    page.getByRole("heading", {
      name: "All providers unavailable",
      exact: true,
    }),
  ).toBeVisible();
  await discover(page);
  await expect(page.getByRole("alert")).toContainText(/verify/);
  await expect(page.locator('a[href*="bad.invalid"]')).toHaveCount(0);
});
test("recovery reuses the interrupted request and hides data on expiry", async ({
  page,
}) => {
  const now = Date.now();
  await page.clock.install({ time: now });
  const ids: string[] = [];
  await page.route(path, (route) => {
    const id = route.request().postDataJSON().requestId;
    ids.push(id);
    if (ids.length === 1) return route.abort();
    return route.fulfill({
      json: {
        result: {
          ...response(id, [lead("expires")]),
          validUntil: new Date(now + 120000).toISOString(),
        },
      },
    });
  });
  await visit(page);
  await discover(page);
  await page.getByRole("button", { name: "Retry request" }).click();
  await expect(
    page.getByText("Software intern expires", { exact: true }),
  ).toBeVisible();
  await page.clock.fastForward(121000);
  await expect(
    page.getByText("Software intern expires", { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText(/Search expired/)).toBeVisible();
  expect(ids).toHaveLength(2);
  expect(ids[1]).toBe(ids[0]);
});

test("pending and expired requests recover with read-only requests", async ({
  page,
}) => {
  const paths: string[] = [];
  let id = "";
  await page.route(path, (route) => {
    const req = route.request();
    paths.push(req.method());
    if (req.method() === "POST") {
      const body = req.postDataJSON();
      id = body.requestId;
      expect(body).toEqual({
        requestId: id,
        profileId: "class-2028",
        scope: "worldwide",
      });
      return route.fulfill({ status: 409, json: { error: "pending" } });
    }
    expect(req.url()).toMatch(new RegExp(`/${id}$`));
    return route.fulfill({ status: 410, json: { error: "expired" } });
  });
  await visit(page);
  await page.getByLabel("Graduation year").selectOption("class-2028");
  await page.getByLabel("Work location").selectOption("worldwide");
  await discover(page);
  await expect(page.getByRole("alert")).toContainText("still running");
  await page.getByRole("button", { name: "Check status" }).click();
  await expect(page.getByRole("alert")).toContainText("Search expired");
  expect(paths).toEqual(["POST", "GET"]);
});
test("access denial, rate limiting and a disabled backend never auto-start a search", async ({
  page,
}) => {
  const attempts = [401, 429, 503];
  await page.route(path, (route) =>
    route.fulfill({
      status: attempts.shift() ?? 500,
      json: { error: "server diagnostics" },
    }),
  );
  await visit(page);
  await discover(page);
  await expect(page.getByRole("alert")).toContainText("Access denied");
  await discover(page);
  await expect(page.getByRole("alert")).toContainText("Too many requests");
  await discover(page);
  await expect(page.getByRole("alert")).toContainText(
    "Evaluation is still available",
  );
  await expect(page.getByRole("link", { name: "Evaluation" })).toHaveAttribute(
    "href",
    "/archive",
  );
  await expect(page.getByText("server diagnostics")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Retry request" })).toHaveCount(
    0,
  );
});
test("expiring an older view keeps recovery for a new search", async ({
  page,
}) => {
  const now = Date.now();
  await page.clock.install({ time: now });
  let requests = 0;
  await page.route(path, (route) => {
    if (++requests === 2) return route.abort();
    return route.fulfill({
      json: {
        result: {
          ...response(route.request().postDataJSON().requestId, [
            lead("previous"),
          ]),
          validUntil: new Date(now + 120000).toISOString(),
        },
      },
    });
  });
  await visit(page);
  await discover(page);
  await expect(
    page.getByText("Software intern previous", { exact: true }),
  ).toBeVisible();
  await discover(page);
  const retry = page.getByRole("button", { name: "Retry request" });
  await expect(retry).toBeVisible();
  await page.clock.fastForward(121000);
  await expect(
    page.getByText("Software intern previous", { exact: true }),
  ).toHaveCount(0);
  await expect(retry).toBeVisible({ timeout: 800 });
});

const evidence = {
  state: "read",
  closing: "rolling",
  date: null,
  open: false,
  conflict: false,
  findings: [
    {
      field: "cohort",
      value: "2027",
      strength: "explicit",
      quote: "Graduating class of 2027.",
    },
    {
      field: "deadline",
      value: "Rolling",
      strength: "explicit",
      quote: "Applications accepted on a rolling basis.",
    },
  ],
} satisfies NonNullable<Lead["details"]>;

test("description evidence distinguishes likely leads, conflicting requirements and stale employer dates", async ({
  page,
}, info) => {
  const quote = "Required experience: <b>one year</b> & SQL.";
  const items: Lead[] = [
    {
      ...lead("rolling"),
      action: "likely",
      cohorts: [2027],
      details: {
        ...evidence,
        findings: [...evidence.findings, ...evidence.findings],
      },
      reasons: ["The cohort matches. Confirm the closing date."],
    },
    {
      ...lead("uncertain"),
      details: {
        ...evidence,
        state: "truncated",
        closing: "conflict",
        conflict: true,
        findings: [
          {
            field: "degree",
            value: "BTech",
            strength: "required",
            quote: "BTech candidates only.",
          },
          {
            field: "branch",
            value: "Computer science",
            strength: "preferred",
            quote: "Computer Science students preferred.",
          },
          { field: "skills", value: "SQL", strength: "required", quote },
          { field: "experience", value: "1 year", strength: "required", quote },
          {
            field: "authorization",
            value: "Sponsorship",
            strength: "unclear",
            quote: "Ask about sponsorship.",
          },
          {
            field: "enrollment",
            value: "Enrolled",
            strength: "required",
            quote: "Must be currently enrolled.",
          },
        ],
      },
    },
    {
      ...lead("missing"),
      details: {
        ...evidence,
        state: "missing",
        closing: "unknown",
        findings: [],
      },
    },
    {
      ...lead("old"),
      action: "expired",
      reasons: ["The 2016 application deadline has passed."],
      details: {
        ...evidence,
        closing: "date",
        date: "2016-12-31",
        findings: [
          {
            field: "deadline",
            value: "2016-12-31",
            strength: "explicit",
            quote: "Apply by 31 December 2016.",
          },
        ],
      },
    },
  ];
  await page.route(path, (route) =>
    route.fulfill({
      json: {
        result: {
          ...response(route.request().postDataJSON().requestId, items),
          policyVersion: "discovery-v2",
        },
      },
    }),
  );
  await visit(page);
  await discover(page);
  await expect(
    page.getByRole("heading", { name: "Likely matches · 1" }),
  ).toBeVisible();
  await expect(
    page.getByText("Rolling applications", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/^Fit /)).toHaveCount(0);
  const row = (id: string) =>
    page.getByRole("listitem").filter({ hasText: `Software intern ${id}` });
  const open = (id: string) => row(id).locator("summary").press("Enter");
  await expect(row("rolling").locator("summary")).toContainText(
    "Source evidence · 2",
  );
  await expect(
    row("rolling").getByText("Graduation years listed · 2027"),
  ).toBeVisible();
  await open("rolling");
  await expect(
    row("rolling").getByText("Graduating class of 2027.", { exact: true }),
  ).toBeVisible();
  await expect(
    row("rolling").getByText("Explicit", { exact: true }).first(),
  ).toBeVisible();
  await open("uncertain");
  await expect(
    row("uncertain").getByText("Computer science", { exact: true }),
  ).toBeVisible();
  await expect(
    row("uncertain").getByText("Preferred", { exact: true }),
  ).toBeVisible();
  await expect(
    row("uncertain").getByText("Unclear", { exact: true }),
  ).toBeVisible();
  await expect(
    row("uncertain").getByText(quote, { exact: true }).first(),
  ).toBeVisible();
  await expect(row("uncertain").locator("blockquote b")).toHaveCount(0);
  await expect(
    row("uncertain").getByText(/Description incomplete/),
  ).toBeVisible();
  await expect(
    row("uncertain").getByText(/Conflicting evidence/),
  ).toBeVisible();
  await expect(
    row("missing").getByText(/Description unavailable/),
  ).toBeVisible();
  await page.locator("summary").filter({ hasText: "Expired" }).click();
  await expect(
    page.getByText("The 2016 application deadline has passed."),
  ).toBeVisible();
  await expect(page.getByText(/2016-12-31 · Time unknown/)).toBeVisible();
  await page
    .locator("li")
    .filter({ hasText: "jobicy:old" })
    .locator("summary")
    .press("Enter");
  await expect(page.getByText("Apply by 31 December 2016.")).toBeVisible();
  await expect(page.locator('a[href*="100-old"]')).toHaveCount(0);
  await accessible(page);
  await page.screenshot({
    path: info.outputPath("evidence.png"),
    fullPage: true,
  });
});
test("reject invalid evidence instead of exposing unsupported decisions", async ({
  page,
}) => {
  const invalid = [
    { findings: Array(13).fill(evidence.findings[0]) },
    { findings: [{ ...evidence.findings[0], value: "x".repeat(121) }] },
    { findings: [{ ...evidence.findings[0], quote: "x".repeat(201) }] },
    { findings: [{ ...evidence.findings[0], strength: "assumed" }] },
    { closing: "date", date: "2026-02-30" },
    { closing: "instant", date: null },
  ].map((change) => ({ ...lead("bad"), details: { ...evidence, ...change } }));
  const invalidRows = [
    ...invalid,
    lead("bad"),
    { ...lead("bad"), action: "likely", score: 55, details: evidence },
    {
      ...lead("bad"),
      deadline: "2030-01-01T00:00:00Z",
      details: { ...evidence, closing: "date", date: "2030-01-01" },
    },
  ];
  let index = 0;
  await page.route(path, (route) => {
    const result = response(route.request().postDataJSON().requestId, [
      lead("bad"),
    ]);
    return route.fulfill({
      json: {
        result: {
          ...result,
          policyVersion: "discovery-v2",
          leads: [invalidRows[index++]],
        },
      },
    });
  });
  await visit(page);
  for (const _ of invalidRows) {
    const requested = page.waitForResponse(path);
    await discover(page);
    await requested;
    await expect(page.getByRole("alert")).toContainText(/verify/);
    await expect(page.getByText("Software intern bad")).toHaveCount(0);
  }
  expect(index).toBe(invalidRows.length);
});
test("a failed refresh identifies cached listings separately from pagination", async ({
  page,
}) => {
  await page.route(path, (route) => {
    const result = response(route.request().postDataJSON().requestId, [
      lead("cached"),
    ]);
    result.status = "partial";
    result.coverage = result.coverage.map((c) =>
      c.source === "jobicy"
        ? { ...c, refreshFailure: "failed", pagesRead: 0 }
        : c,
    );
    return route.fulfill({ json: { result } });
  });
  await visit(page);
  await discover(page);
  await expect(
    page.getByText("Cached listings", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(/Refresh failed. Showing earlier listings/),
  ).toBeVisible();
  await expect(page.getByText(/Later page failed/)).toHaveCount(0);
});

test("AI checks stay opt-in, re-rank locally, and never send a profile", async ({
  page,
}) => {
  let paid = 0;
  const report = {
    partial: false,
    facts: [
      {
        kind: "skill",
        value: "Python",
        level: "preferred",
        quote: "Python preferred.",
      },
    ],
  };
  await page.route(path, (route) => {
    const result = response(route.request().postDataJSON().requestId, [
      { ...lead("1"), details: evidence },
    ]);
    result.policyVersion = "discovery-v2";
    return route.fulfill({ json: { result } });
  });
  await page.route("**/api/discovery/fit/*", (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({
        json: { ready: true, options: { "jobicy:1": paid ? report : null } },
      });
    expect(route.request().postDataJSON()).toEqual({ id: "jobicy:1" });
    paid++;
    return route.fulfill({ json: report });
  });
  await visit(page);
  await discover(page);
  await page.getByText(/AI profile fit/).click();
  await page.getByText(/Your profile ·/).click();
  await page.getByLabel("Degree", { exact: true }).fill("Private degree");
  await page.getByLabel("Skills, separated by commas").fill("Python");
  expect(paid).toBe(0);
  await page.getByRole("button", { name: "Check fit with AI" }).click();
  await expect(page.getByText("1 overlap", { exact: true })).toBeVisible();
  await page.getByText(/AI evidence ·/).click();
  await expect(
    page.getByText("Python preferred.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear profile" }).click();
  await expect(page.getByText("0 overlaps", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Reload saved checks" }).click();
  await accessible(page);
  expect(paid).toBe(1);
});

test("separates previously seen board links from roles to explore", async ({
  page,
}) => {
  await page.route(path, (route) => {
    const result = response(route.request().postDataJSON().requestId, [
      lead("current"),
    ]);
    result.status = "partial";
    result.coverage[1] = {
      ...result.coverage[1],
      source: "himalayas",
      checkedAt: stamp,
      truncated: false,
      rejected: 0,
      status: "stale",
      retryAfter: 3600,
    };
    const { company, title, url, location, expiresAt } = lead(
      "archived",
      "himalayas",
    );
    result.previous = {
      checkedAt: new Date(Date.now() - 7200000).toISOString(),
      items: [{ company, title, url, location, expiresAt: expiresAt ?? stamp }],
    };
    return route.fulfill({ json: { result } });
  });
  await visit(page);
  await discover(page);
  await expect(
    page.getByRole("heading", { name: "1 role to explore" }),
  ).toBeVisible();
  await expect(page.getByText("Refresh limited")).toBeVisible();
  await expect(page.getByText(/Last retrieved/)).toBeVisible();
  await page.getByText(/Previously seen · 1/).click();
  await expect(
    page.getByRole("link", { name: /Software intern archived/ }),
  ).toHaveAttribute("href", lead("archived", "himalayas").url);
  await expect(page.getByText(/Next refresh/)).toBeVisible();
  await accessible(page);
});

test("onboarding orders review leads and prefills Fit without exporting student details", async ({
  page,
}) => {
  await page.route("**/api/profile", (r) =>
    r.fulfill({
      json: {
        id: "student",
        username: "student",
        saved: {
          revision: crypto.randomUUID(),
          profile: {
            year: "2031",
            name: "Robin",
            field: "Design",
            scope: "worldwide",
            roles: ["Design"],
            city: "Pune",
            skills: ["Figma", "C++"],
            kinds: [],
            modes: [],
          },
        },
      },
    }),
  );
  await page.route(path, (r) => {
    const body = r.request().postDataJSON();
    expect(body).toEqual({
      requestId: expect.any(String),
      scope: "worldwide",
      profileId: "class-2031",
    });
    const result = response(body.requestId, [
      { ...lead("1"), details: evidence },
      {
        ...lead("2"),
        details: evidence,
        title: "UI designer intern",
        skills: ["figma"],
      },
    ]);
    result.scope = "worldwide";
    result.profileId = "class-2031";
    result.policyVersion = "discovery-v2";
    return r.fulfill({ json: { result } });
  });
  await page.route("**/api/discovery/fit/*", (r) =>
    r.fulfill({
      json: { ready: true, options: { "jobicy:1": null, "jobicy:2": null } },
    }),
  );
  await visit(page);
  await discover(page);
  await expect(
    page.getByText("Matches your preferences · Design · Figma"),
  ).toBeVisible();
  await expect(page.locator("ol li h3").first()).toHaveText(
    "UI designer intern",
  );
  await page.getByText(/AI profile fit/).click();
  await page.getByText(/Your profile ·/).click();
  await expect(page.getByLabel("Field of study")).toHaveValue("Design");
  await expect(page.getByLabel("Skills, separated by commas")).toHaveValue(
    "Figma, C++",
  );
  await accessible(page);
});

test("filtering and revealing a specific AI role never starts another paid request", async ({
  page,
}) => {
  let searches = 0,
    charges = 0;
  await page.route(path, (r) => {
    searches++;
    const result = response(r.request().postDataJSON().requestId, [
      { ...lead("1"), details: evidence },
      { ...lead("2"), details: evidence },
    ]);
    result.policyVersion = "discovery-v2";
    return r.fulfill({ json: { result } });
  });
  await page.route("**/api/discovery/fit/*", (r) => {
    if (r.request().method() === "POST") charges++;
    return r.fulfill({
      json: { ready: true, options: { "jobicy:1": null, "jobicy:2": null } },
    });
  });
  await visit(page);
  await discover(page);
  await page.getByRole("button", { name: "Edit search" }).click();
  await expect(page.getByLabel("Graduation year")).toBeFocused();
  const search = page.getByLabel("Search within results");
  await search.fill("no such role");
  await expect(
    page.getByText("No listings match these filters."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await search.fill("intern 2");
  await page.getByLabel("Filter results by decision").selectOption("review");
  await page.getByRole("button", { name: "Review AI fit" }).click();
  await expect(
    page.getByRole("combobox", { name: "Jobicy role", exact: true }),
  ).toHaveValue("jobicy:2");
  expect(charges).toBe(0);
  expect(searches).toBe(1);
});
