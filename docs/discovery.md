# Manual live discovery

Open [Discovery](https://sprout-radar-probe.tutankhaman.workers.dev/discover) with the operator token. Choose a graduation year and work location. **Discover** starts a new search and can consume Xpectrum credits. Closing the page does not refund an invocation. To reopen a saved result in this tab, enter the token and choose a request under **Search history**. A read never invokes a provider or Xpectrum. **Evaluation** returns to the fixed cases.

## What the numbers mean

The Worker checks internships and early-career jobs on each board. It reads both first pages before requesting a second page for either filter, with a maximum of 20 records per page. Jobicy supplies a continuation cursor. Himalayas uses numbered pages, so even a short first page can trigger a second request. A rate limit stops further calls to that board. The coverage panel counts successful pages across both filters and flags partial searches.

One Xpectrum invocation screens at most 80 distinct source records. Each board gets 40 places and the other board can use any unfilled places. Within a board earlier pages take priority. The panel reports overflow separately from listings excluded by the workflow. A wider search does not establish class eligibility.

The Worker checks HTTPS destinations, payload sizes, timestamps and provider links. Repeated hits for the same posting are counted separately from rejected input. Conflicting versions of a provider record are rejected. A partial query leaves the usable results visible. Empty and unavailable are distinct. Counts cover this sample only.

- [Jobicy](https://jobicy.com/jobs-rss-feed) provides posting dates, roles and geographic labels. APAC alone leaves India eligibility open.
- [Himalayas](https://himalayas.app/api) provides update times, country and time zone restrictions. Worldwide requires unrestricted access. The app links directly to each provider and preserves the original application link. See the [Himalayas terms](https://himalayas.app/terms).
- The provider integrations do not supply verified graduation cohorts or employer deadlines. A board expiry only limits how long a listing can be displayed. Expect unranked leads with verification questions and explicit exclusions. Class comparison is available only when cohort evidence exists.
- Discovery v1 checks matching posting identifiers or exact links. Similar titles alone never merge. Confirmed rows would score the percentage of TypeScript, SQL and Python matched in title or tags. Ties use recency then input order. Unverified rows use recency alone with stable ties.

The original one-page preview on 20 December 2026 screened 40 India listings after six overlapping hits. All 40 required verification. The worldwide sample contained 26 listings. Eight were excluded and 18 required verification. The expanded two-page preview later screened 78 India listings after removing eight overlaps. Worldwide it screened 46 listings and excluded 19 for location restrictions. The remaining 27 needed verification. The samples may overlap and change over time. No listing payloads are included in this repository.

## Private setup

1. Run `bun install --frozen-lockfile` and `bun run build:nodes`. Create an independent, private Xpectrum workflow with a form trigger. Add one required paragraph named `facts` with a maximum length of 24000.
2. Connect a JavaScript Custom Function named **Evaluate leads**. Map its `facts` input from the form. Paste the complete generated `artifacts/discovery.js` from [the decision source](../workflows/discovery.ts). Declare `result` as an object. Connect an End node directly to the function and return its object as `result`.
3. Test with `{"now":1800000000000,"health":[true,false],"rows":[]}`. Expect partial coverage and zero decisions. Publish privately and generate a dedicated workflow secret. No timer, model or public import is needed.
4. Apply [the additive migration](../migrations/0003_discovery.sql) to the preview D1 database. Keep the existing operator token and rate limiter. Set `DISCOVERY_API_KEY` through Worker secrets and keep any local copy in the ignored .env. Never substitute the Radar key. Build the front end with `bun run build` and deploy to the protected preview.
5. To stop new searches set the Worker variable `DISCOVERY_DISABLED` to `true`. Keep that variable in deployment configuration while disabled. Verify a new authenticated search returns 503 and Morning Five still runs. Re-enable by removing the variable. Existing valid reads remain available.

Only indexes, anonymous group numbers, eligibility signals, times, skill counts and source health reach Xpectrum. The Worker validates every terminal decision against the same policy before attaching employer names and provider URLs. It never fills an outage with synthetic data. Provider batches are shared per scope for up to an hour and refreshed before expiry. Retry-After can extend the request backoff. Results are scoped to the operator session and expire by the earliest listing expiry or cache limit. A failed source shortens result availability to one minute. D1 rejects expired reads immediately. The next search clears expired result bodies and removes request identifiers after 24 hours. Source cache entries are replaced on refresh. The browser stores only request identifiers and the session ID for discovery.

## Verification

Run the repository checks in [the README](../README.md). Provider and browser tests use invented records. The private draft test covered a partial response and the published workflow returned all 80 decisions in a full-size input test. The deployed Chromium and WebKit checks each used one search and one read after refresh. The eight published Radar cases matched their unchanged local evaluations.
