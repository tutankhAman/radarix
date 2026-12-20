# Live briefing

Open the protected preview at the root or `/archive`. The diagnostic flow remains at `/probe`. Start with Morning five, inspect **2 sources**, then open Review. For an alternative demonstration choose **Run comparison · 2028**. The briefing compares the input records, policy and evaluation instant before attributing changes to the class. The multiple-match scenario shows three ranked recommendations.

## Stream contract

An authenticated session POST to `/api/runs` accepts `application/x-ndjson`. The Worker consumes Xpectrum events privately. Only the following fields reach the UI. The examples abbreviate IDs and omit the full result.

| Event       | Fields                                          | Meaning                                       |
| ----------- | ----------------------------------------------- | --------------------------------------------- |
| started     | requestId, runId                                | Xpectrum accepted the run                     |
| stage       | requestId, runId, stage, status, optional count | An allowed step finished                      |
| completed   | requestId, runId, result, optional retryToken   | Validated terminal result with archive status |
| interrupted | requestId                                       | No confirmed result                           |

Feed A, Feed B, Normalize, Merge, Deadline, Eligibility, Review, Score and Rank are the allowed steps. Ignore duplicate or stale events. A completed feed request can report an exception. The final validated records and feed errors determine the displayed counts. A saved replay returns JSON without another workflow invocation. Check saved result performs a GET. An interruption before persistence may leave nothing to retrieve. An explicit retry after the two-minute reservation expires can execute the workflow again.

## Verification on 20 December 2026

Desktop Chromium and mobile WebKit ran morning-five against the protected preview, inspected both sources, corrected B-202, reopened both revisions after refresh and switched profiles. Desktop also ran feed-a-down. Captured live streams for morning-five, class-2028, feed-a-down and empty each emitted nine allowed steps. Browser tests use controlled responses for disconnect, conflicts, reduced motion, keyboard navigation, focus and duplicate prevention.

Unthrottled Chromium 161.0.8219.4 at 1440 × 900 used ten fresh contexts per build. Phase D p75 LCP was 1,204 ms and Phase E p75 was 1,260 ms. The build measured 106,621 gzip bytes across all JavaScript. Five motions using the captured morning-five result on the hosted page produced 102 frame intervals with a median of 16.7 ms and none above 33 ms. These numbers describe the reference desktop.
