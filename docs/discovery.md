# Manual live discovery

Open [Discovery](https://sprout-radar-probe.tutankhaman.workers.dev/discover). Choose a graduation year from 2026 through 2032 and a work location. Signed-in students start with their saved choices. The browser orders results within each screening group by matching roles, skills, city, work mode and opportunity type. The screening score still uses the reference skills. **Discover** starts a new search and can consume Xpectrum credits. Closing the page does not refund an invocation. Use **Open last search** or select an entry in **Search history**. This tab retains up to 20 request IDs with check and expiry times. A read never invokes a provider or Xpectrum. **Evaluation** returns to the fixed cases.

## What the numbers mean

The Worker checks internships and early-career jobs. On Jobicy and Himalayas it reads both first pages before requesting a second page for either filter, with up to four pages per filter and 20 records per page. Repeated pages or cursors stop that filter. Jobicy supplies a continuation cursor. Himalayas uses numbered pages, so even a short first page can trigger a second request. A rate limit stops further calls to that board. The coverage panel counts successful pages across both filters and flags partial searches.

One Xpectrum invocation screens at most 80 distinct source records. The Worker gives each provider one place per round until it runs out of records or reaches 80. Five full providers get 16 places each. When a provider exceeds its share, known exclusions and expired roles go last. The Worker favors region and graduation matches, upcoming deadlines and internships in that order. Equal candidates retain source order. Xpectrum makes the final decisions. The panel reports overflow separately from listings excluded by the workflow. A wider search does not establish class eligibility.

The Worker checks HTTPS destinations, payload sizes, timestamps and provider links. Repeated hits for the same posting are counted separately from rejected input. Conflicting versions of a provider record are rejected. A partial query leaves the usable results visible. Empty and unavailable are distinct. Counts cover this sample only.

- [Jobicy](https://jobicy.com/jobs-rss-feed) provides posting dates, roles and geographic labels. APAC alone leaves India eligibility open.
- [Himalayas](https://himalayas.app/api) provides update times, country and time zone restrictions. Worldwide requires unrestricted access. The app links directly to each provider and preserves the original application link. See the [Himalayas terms](https://himalayas.app/terms).

## Employer index

The [roster](../src/discovery/providers/boards.ts) covers 100 public employer boards. Each response is limited to 1 MB and 1,000 postings.

- [Greenhouse](https://docs.greenhouse.io/job-board.html) supplies titles, locations, links and update times for 57 boards including Canonical, Groww and Razorpay. The summary feed omits descriptions, so cohort and deadline remain unverified.
- [Ashby](https://developers.ashbyhq.com/docs/public-job-posting-api) supplies listed roles, publication times and descriptions for 29 boards including Sarvam, SpotDraft and Atlan.
- [Lever](https://github.com/lever/postings-api) supplies creation times, requirements and closing text for 14 boards including FamPay, Zeta and CRED.

The Worker checks each link against the board and posting ID. It recognizes roles such as SDE I, apprenticeships and graduate trainees. These labels alone cannot confirm a student's eligibility. India searches include supported Indian locations and worldwide roles. Worldwide requires an explicit worldwide label. A bare “Remote” label is insufficient.

After deployment, a [Cloudflare Cron Trigger](https://developers.cloudflare.com/workers/configuration/cron-triggers/) runs at the start of each hour (UTC). Each tick refreshes up to ten boards with three simultaneous requests at most. One rotation takes 10 hours, with up to 240 employer requests per day. The Worker saves normalized postings under board-specific keys in the existing D1 discovery_sources table. No new migration is needed. This consumes Worker, network and D1 resources. The scheduled handler never calls Xpectrum or the Fit model. The evaluation schedule is unchanged.

Before the first indexed refresh for a platform, a manual search can use its original board (Canonical, Sarvam or FamPay). During warm-up, missing boards count toward partial coverage. Indexed board data expires after 11 hours and is excluded during the final 40 seconds. A failed board cannot supply stale listings. Retry-After can postpone the next refresh. Set DISCOVERY_DISABLED to true to stop the background refresh and new manual searches.

To check the schedule locally, use a local D1 database with migration 0003 applied. Run the board-index integration tests for a mocked full rotation, cooldown, expiration and recovery. Parser tests cover saved two-provider searches. Browser tests check five-provider links in Chromium and WebKit.

## Check an employer’s wording

Open **Source evidence** on a result. Look for the quoted year, degree, field of study, enrollment, skills, experience, work authorization and closing date. A preferred qualification alone does not block a match. Use **Compare** when specific graduation years are available to rerun the same snapshot for the other class. This makes another Xpectrum call. Follow the board link to confirm details before applying.

The Worker reads the description supplied by each board. It does not crawl linked employer sites. [English extraction rules](../src/discovery/extract/index.ts) strip markup and keep up to 12 findings with excerpts of at most 200 characters. They can miss unusual wording, other languages and conditions absent from the feed. A missing excerpt means the rule found no usable text. The source may still impose a condition.

The private [Xpectrum function](../workflows/discovery.ts) screens anonymous facts against the selected cohort and location. An explicit invitation to all graduation years can satisfy the cohort check. A board expiry limits display and never supplies an employer deadline.

| Result             | Interpretation                                                                                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Confirmed          | The year and region match, the employer gives a future cutoff with a time zone and no detected requirement is unresolved.                                                |
| Likely             | The same fit checks pass with a rolling or unknown deadline. Verify that applications remain open.                                                                       |
| Needs verification | Evidence is incomplete, ambiguous or conflicts, or the preset profile cannot answer a requirement. Date-only cutoffs remain here until the last possible local day ends. |
| Excluded           | The region or an unambiguous cohort restriction rules out the selection.                                                                                                 |
| Expired            | A reliable cutoff has passed. A calendar date without a zone expires only after the day ends at UTC−12.                                                                  |

Only confirmed leads score the percentage of TypeScript, SQL and Python found in tags, titles or qualified mentions. Scores measure overlap with a fixed preference list. Ties use recency then input order. A repeated posting ID or exact link can identify a duplicate. Similar titles alone cannot.

See [AI profile fit](fit.md) for optional model-assisted Jobicy checks, privacy, activation and cost controls.

## Preview samples

The original one-page preview on 20 December 2026 screened 40 India listings after six overlapping hits. All 40 required verification. The worldwide sample contained 26 listings. Eight were excluded and 18 required verification. The expanded two-page preview later screened 78 India listings after removing eight overlaps. Worldwide it screened 46 listings and excluded 19 for location restrictions. The remaining 27 needed verification. The samples may overlap and change over time. No listing payloads are included in this repository.

The description-aware preview on 20 December checked 76 India listings for the class of 2027. It found excerpts for 69 and left 75 under review. One listing explicitly included 2027 but still needed other checks. Switching to 2028 excluded that listing. Worldwide, 38 of 46 listings had excerpts. Xpectrum flagged one application deadline from October 2016, excluded 19 listings and left 26 under review. Neither search produced a confirmed or likely match.

## Private setup

1. Run `bun install --frozen-lockfile` and `bun run build:nodes`. Create an independent, private Xpectrum workflow with a form trigger. Add one required paragraph named `facts` with a maximum length of 24000.
2. Connect a JavaScript Custom Function named **Evaluate leads**. Map its `facts` input from the form. Paste the complete generated `artifacts/discovery.js` from [the decision source](../workflows/discovery.ts). Declare `result` as an object. Connect an End node directly to the function and return its object as `result`.
3. Test with `{"v":2,"profileBit":1,"now":1800000000000,"health":[true,false],"rows":[]}`. Expect partial coverage and zero decisions. Publish this dual-version function before upgrading the Worker. Existing snapshots keep their original policy for comparisons. For a new installation, publish privately and generate a dedicated workflow secret. No timer, model or public import is needed.
4. Apply [the additive migration](../migrations/0003_discovery.sql) to the preview D1 database. Keep the existing operator token and rate limiter. Set `DISCOVERY_API_KEY` through Worker secrets and keep any local copy in the ignored .env. Never substitute the Radar key. Build the front end with `bun run build` and deploy to the protected preview.
5. To stop new searches set the Worker variable `DISCOVERY_DISABLED` to `true`. Keep that variable in deployment configuration while disabled. Verify a new authenticated search returns 503 and Morning Five still runs. Re-enable by removing the variable. Existing valid reads remain available.

Only indexes, anonymous group numbers, eligibility signals, times, skill counts and source health reach Xpectrum. The Worker validates every terminal decision against the same policy before attaching employer names and provider URLs. It never fills an outage with synthetic data. Jobicy and Himalayas batches are shared per scope for up to an hour and refreshed before expiry. Retry-After can extend the request backoff. Results are scoped to the browser session and expire by the earliest upcoming employer cutoff, listing expiry or cache limit. A failed source normally shortens result availability to one minute. When a stale board has at least ten minutes of backoff left, fresh results from other boards can remain available for up to ten minutes. D1 rejects expired reads immediately. The next search clears expired result bodies and removes request identifiers after 24 hours. During a Himalayas cooldown, Previously seen can show up to 80 links from a retained batch. Each must stay within 24 hours of collection and within known board and application deadlines through the full search lifetime. These links are outside current counts, AI checks and Xpectrum decisions. Source cache entries are replaced on refresh. The browser stores only request identifiers and the session ID for discovery.

## Verification

Run the repository checks in [the README](../README.md). Provider and browser tests use invented records. The private draft test covered a partial response and the published workflow returned all 80 decisions in a full-size input test. Chromium checked a live India search and a comparison. WebKit checked a worldwide search. Both reopened the original after refresh without another paid call. The eight published Radar cases matched their unchanged local evaluations.
