# Xpectrum platform checks

These are synthetic connection tests from 20 December 2026 IST. They prove only the input, transport and output path. The fixture is defined in workflows/nodes/echo.ts.

## Callable workflow

1. In Sprout Probe, [form submission](https://docs.xpectrum.dev/workflow/triggers) requires the short text field `caseId`. Enter `morning-five`.
2. Verify IDs is a JavaScript [Custom Function](https://docs.xpectrum.dev/nodes/transform). Map caseId by name. The editor passes an object to main. Replace its default output field with caseId (string) and ids (array[string]). Keeping the default produced “Output output is missing.” With the explicit types the node succeeded in 175 ms. An unknown case failed in 178 ms. Keep the sandbox stack private.
3. [End](https://docs.xpectrum.dev/nodes/start-and-output) maps both values from Verify IDs. The three-step editor run took 286 ms with zero tokens. The authoring interface reported no graph gaps, no unpublished changes and a byte-for-byte match with artifacts/echo.js.
4. The published [Runs API](https://docs.xpectrum.dev/developers/runs) returned A-101, B-201, A-102, B-202 and A-103 in order. Successful steps had null errors and the terminal event had an empty error string. The proxy checks both the completion and stream terminator. A nonempty error or interrupted stream fails verification.

## HTTP transport

An isolated [API Request](https://docs.xpectrum.dev/nodes/tools) used five-second connect, read and write limits. The health endpoint returned 200 in 120 ms with the JSON body encoded as a string. A missing path returned 404 and stopped the node in 141 ms. After selecting [Take failure path](https://docs.xpectrum.dev/agentic-flow/error-handling), the same request produced Error handled in 130 ms, with error_type HTTPResponseCodeError and an error_message. This means a status switch alone cannot handle the outage case. The temporary request node was removed before publishing.

## Morning workflow

Sprout Morning runs a native daily trigger in Asia/Kolkata with Exactly on time selected. Connect the trigger directly to Verify IDs. Choose JavaScript, remove var1 and paste artifacts/scheduled.js. Declare caseId as string and ids as array[string]. Map both to Output. The compiled function supplies morning-five to the same implementation as the form. A manual preview completed in 211 ms with the expected five IDs.

## Browser and service measurements

The protected Worker version `03d77e63-b764-4f5e-8b65-9da08ba5a640` ran the compiled proxy. The first three-attempt trial after deployment had two successes and one HTTP 502. A separate trial completed all three requests. The two browser runs used actual credentials with tracing disabled and screened the returned bodies for the token and key prefix.

| Client           | Service (ms) | Total (ms) |
| ---------------- | -----------: | ---------: |
| Chromium desktop |          245 |        869 |
| WebKit mobile    |          255 |       1181 |
| Timing trial 1   |          196 |       1425 |
| Timing trial 2   |          245 |        691 |
| Timing trial 3   |          229 |        773 |

Use `bun scripts/live-browser.ts` for two billable browser checks. Recordings stay under ignored private directories. Keep the operator token separate from the workflow secret. Check schedule runs in [workflow history](https://docs.xpectrum.dev/workflow/run-and-monitor).

The media-type fix deployed as version `0e1740e5-7bfe-45fe-8c39-b18ae12bd345`. Its three requests took 1,094, 649 and 652 ms end to end. Service times were 220, 217 and 214 ms respectively. The run ID prefixes were `63afa5f4`, `05caa6ee` and `a3d359bf`. The Worker needs the fetch_redirect_error compatibility flag to reject redirects on authenticated POSTs.

## Scheduler failure and recovery

In the original graph, Tools → Flows exposed Sprout Probe with its caseId field. The child call succeeded in 273 ms and the four-step preview took 543 ms. The 08:55 IST trigger fired 17 seconds after the scheduled instant. History showed “Unknown error” in the child call with no step data. Adding a failure path passed preview but the 09:00 scheduled run still failed. The cause remains unknown. We removed the nested call and its result parser from the scheduled graph.

The standalone three-step run succeeded in History on 20 December 2026. Xpectrum labels scheduled invocations API. The schedule identity and trigger input showed `scheduled_for` at 03:36:00 UTC and `fired_at` at 03:36:17.164091 UTC, matching 09:06 IST with a 17.164-second delay. Execution took 405 ms. Output contained `morning-five` and the ordered IDs A-101, B-201, A-102, B-202, A-103. After republishing and reloading, the daily trigger showed its next run on 21 December at 09:00 Asia/Kolkata, Exactly on time. Allow for scheduler latency even with that setting.

## Observed limits

The form allows 64 characters for caseId. The runtime accepted a 757-byte JavaScript bundle, an object argument and an array of strings. The tool’s json output is an array of objects. The editor also offers object, number and numeric array types. The code schema did not specify hard CPU, memory or payload ceilings. These tests do not establish those ceilings. The Worker enforces its own request, stream and duration limits.

## Morning archive verification on 20 December 2026

The earlier three-step version is historical. The five-step Morning version uses a native daily trigger, Morning slot, Call Radar, Read result and Morning result. The current variable picker omitted trigger fields, so Morning slot computes the latest 09:00 Asia/Kolkata boundary at execution. A delay of a full day would map to a different slot. Evaluation time stays fixed at 18 December 2026 09:00 IST.

Set Call Radar to PUT the raw JSON from Morning slot.payload to the protected Worker at `/api/archive/morning`. Use the custom Authorization header with the dedicated Bearer credential. The built-in Bearer selection returned 401 in the editor. Keep the credential private. The Worker checks the case, profile, reference time and policy and calls the published Radar workflow using its own secret. The scheduled workflow returns the complete saved result. If storage fails, inspect Call Radar privately. Send the returned result.requestId and retryToken as a JSON object with keys requestId and retryToken to the same authenticated endpoint within one hour. A 503 fails the receipt. Avoid sharing raw request traces.

The editor invocation saved morning-five in 4.885 seconds. The native trigger scheduled for 06:15 UTC fired at 06:15:18.293 UTC and completed all five steps in 0.97 seconds. It returned the saved result. D1 contained one morning request and one run for the 03:30 UTC slot. The records matched both direct browser runs. The test time was restored to 09:00 Asia/Kolkata, exactly on time with catch-up off.

After a temporary suspension, the owner requested recurring execution. We restored and published **Daily 09:00 IST** and verified the next occurrences on 21 and 22 December after reloading. To suspend again, restore the 20 December 11:51 IST form version and publish it. The schedule has no automatic workspace balance cutoff.

## Reviewing a correction

Apply the two D1 migrations in order. The Worker requires DB, LIMIT, PROBE_TOKEN, ARCHIVE_SECRET, RADAR_API_KEY and SCHEDULE_TOKEN. The original probe also uses XPECTRUM_API_KEY. Keep all credentials in Worker secrets and out of client bundles.

Set `PUBLIC_DEMO` to `"true"` to enable the public web UI. The browser sends `X-Sprout-Access: demo` and a random per-tab session ID for saved results. The ID grants access to that tab’s history, so keep it private. Public runs use a separate storage namespace from operator API calls. A supplied Authorization header always requires valid credentials. The schedule and model callback still require their dedicated credentials or one-use tickets. Set `PUBLIC_DEMO` to `"false"` and redeploy to disable anonymous calls. Rate limits apply to public requests, with no overall Xpectrum spending cap.

Open `/archive` and run morning-five. The five input rows produce one recommendation, one merge, two exclusions and one held item. Select Review, confirm B-202 with synthetic evidence for 2027 and recheck. Two records now qualify. Refresh in the same tab and reopen the original. It retains the held decision. This correction applies only to the synthetic B-202 case. The multiple-match fixture demonstrates three ranked results.

Both live desktop Chromium and mobile WebKit completed two POSTs and three GETs apiece. The separate Playwright suite simulates workflow responses to exercise conflicts and connection failures.

## Archive timing

The protected preview received a sealed synthetic five-row save, an identical retry and a GET per iteration. Each of two passes used one warm-up and 20 measured iterations. Each response preserved the run ID and decision records. D1 counted 42 benchmark runs across the two passes, including warm-ups. The second pass used Worker ff838589. Its p95 values in milliseconds were as follows.

| Operation | Round trip | Worker time in D1 store | Remaining network and processing |
| --------- | ---------: | ----------------------: | -------------------------------: |
| Save      |        317 |                     162 |                              157 |
| Read      |        303 |                     162 |                              152 |

Each column is an independent percentile. Server-Timing measures the store call including D1 transport. Remaining time includes request handling and network overhead. These timings exclude Xpectrum execution.
