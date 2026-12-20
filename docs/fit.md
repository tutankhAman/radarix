# AI profile fit

Open [Live discovery](https://sprout-radar-probe.tutankhaman.workers.dev/discover), select India and choose **Discover**. Expand **AI profile fit** when a Jobicy lead is available. Enter any known qualifications in **Your profile**. A blank experience field means unknown, while zero means no full years. Choose a role and select **Check fit with AI** once.

The panel orders checked roles by potential mismatches and then by distinct profile overlaps. Expand **AI evidence** for quoted conditions, including deadlines. Compare the quote with the employer’s wording before applying. The count measures overlap with extracted requirements, not probability of acceptance. Several matching skills can coexist with an unresolved condition. A limited excerpt, ambiguous wording or unspecified location deserves a closer look. The original search decisions and application cutoffs remain authoritative for screening.

## What runs where

- **Worker** checks demo access or operator credentials, loads the session’s saved search, and checks the source snapshot, remaining time, request limit and finite allowance. It accepts only a saved Jobicy ID. It cannot analyze arbitrary URLs or browser-supplied descriptions. Duplicates, expired and excluded leads are unavailable. [Jobicy describes using this feed for AI career tools](https://jobicy.com/tools/newsroom/product-updates/jobicy-updates-its-remote-jobs-api-for-developers-and-partners). [Himalayas terms, section 113](https://himalayas.app/terms) restrict onward sharing. No Himalayas description enters the AI path.
- **Radarix Fit on Xpectrum** takes a single-use ticket and invokes the Worker’s Meta gateway through an API Request step. Xpectrum receives the ticket and a completion receipt. Only an outstanding reservation can trigger a model call. There is no scheduled AI work.
- **Muse Ember 1.1** receives up to 6,000 UTF-8 bytes of cleaned Jobicy text with common contact patterns removed. It sees the [extraction prompt](../workflows/prompts/fit.ts) and the posting. Text can still contain names or other identifying details. The model has no tools. The Worker checks field types, numeric boundaries and exact supporting quotes. Unsupported findings are discarded. A wholly invalid response fails the check. Partial results and excerpts can omit important details. A verbatim quote does not prove the model interpreted it correctly.
- **Browser** handles profile edits and ranking locally. Reset discards temporary edits and restores the saved field and skills when available. Use **Clear profile** to empty Fit inputs without changing your account. Reopening a valid search and expanding the panel loads saved evidence without inference. The model cache uses the posting ID, input, prompt and model. Source passages stay in the private D1 source batch until replacement. The next Fit lookup clears expired report bodies. Reservation rows remain for accounting.

## Private deployment

1. Apply [0004_fit.sql](../migrations/0004_fit.sql) after the Discovery migration. Keep the existing session and rate limiter bindings.
2. Create a separate private Xpectrum workflow. Add a required short text field named `ticket` with limit 64. Connect an API Request to the HTTPS Worker path `/api/discovery/muse`. Select POST and text body. Insert the ticket variable alone. Disable retries, set the read timeout to 30 seconds and connect End without returning posting data. Publish privately.
3. Store the workflow key as `FIT_API_KEY` and the [Meta Model API](https://dev.meta.ai/docs/quickstart) key as `MODEL_API_KEY` in Worker secrets. Keep local copies only in the ignored .env. Keep the original Discovery key separate. Set `FIT_GRANT` to the actual balance observation in Unix milliseconds, a slash, then the balance in whole US cents. Remove this secret to suspend new checks.
4. Verify with an invented posting first. A valid read should survive a profile edit without additional requests. Disable new checks before rotating secrets or changing models. The previous Worker can be restored without a database rollback.

## Pilot budget

The [ledger](../src/discovery/fit/ledger.ts) accepts a balance observation for 12 hours and requires at least $4.00 including the $3 reserve. It permits 32 reservations total across sessions and counts failed attempts. It never renews automatically. The 1¢ allowance per reservation includes an [Xpectrum execution](https://xpectrum.dev/pricing) and [Meta model charges](https://dev.meta.ai/docs/pricing-rate-limits) with minimal reasoning and a 1,800-token output cap. At published prices, 1,000 input and 400 output tokens cost about $0.00121 together. Bills are separate.

This limit covers the Fit pilot. It cannot observe unrelated account activity or enforce a provider-wide credit floor. Check both accounts before enabling the grant. Scheduled Morning and standard Discovery are separate. Do not renew by deleting accounting rows.
