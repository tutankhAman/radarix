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

Sprout Morning uses a native daily schedule, Asia/Kolkata, Exactly on time. Tools → Flows exposed the published Sprout Probe with its caseId field. The child call succeeded in 273 ms. The tool returned text and an array of objects in json. Read result binds results to that array and rejects missing, ambiguous or inconsistent responses. The final Output maps caseId and ids from Read result. A four-step manual preview returned the five expected IDs in 543 ms.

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

The 08:55 IST schedule fired 17 seconds after its scheduled instant. History showed a successful trigger and a failure in Sprout Probe with “Unknown error” and no step data. The same tool call succeeded in editor preview. The cause remains unknown.

The revised graph keeps the tool call visible. Its failure path invokes Run locally on Xpectrum. This separately compiled node requires a tool error and runs the shared echo implementation. It adds a route field set to standalone so that a failed call cannot be presented as a successful nested call. The standalone step returned the expected five IDs in 183 ms in isolation. The healthy path completed in 618 ms in editor preview. The published schedule was restored to daily 09:00 Asia/Kolkata with no spread and checked after reloading.

## Observed limits

The form allows 64 characters for caseId. The runtime accepted a 757-byte JavaScript bundle, an object argument and an array of strings. The tool’s json output is an array of objects. The editor also offers object, number and numeric array types. The code schema did not specify hard CPU, memory or payload ceilings. These tests do not establish those ceilings. The Worker enforces its own request, stream and duration limits.
