# Anonymous student profiles

## Plan and boundaries

1. Give one browser one personal profile per site. Use a server-issued random HttpOnly, SameSite cookie and keep only its digest in D1. Reject public profile IDs and the archive session as credentials. They are visible to scripts. A browser cookie provides continuity on one device. It cannot distinguish people sharing a browser or recover a lost cookie.
2. Add a dedicated table and a same-origin profile API. GET returns a validated profile and revision or null. PUT creates on explicit personal setup and checks the previous revision on edits. DELETE removes that revision and expires the cookie. Limit body size, rate-limit saves, disable caching, expire after 30 days without saving and purge expired rows on writes.
3. Load personal settings before rendering onboarding or discovery. Keep campus result references local. Existing browser-only profiles stay local until the student chooses to save. Report failed saves and deletes. The sample stays in tab storage and bypasses personal profile calls. The fixed judge route and scheduled synthetic evaluation never load profiles.
4. Support every offered graduation year in discovery. Preserve the existing two-cohort encoding and use direct cohort evidence for additional years. Keep the location scope explicit. Prefill field and skills for Fit. Sort leads inside each decision group using stated preferences and show reasons. Never change eligibility, infer work authorization or send free text to the workflow or model.
5. Verify against real D1 semantics, isolated browser sessions, stale writes, reset, outages, sample isolation, all years, mobile and desktop. Compare workflow artifacts and synthetic results. No background searches, account sync or new scheduled runs.

## Revised plan after owner review

The owner selected username and password with Better Auth before deployment. This replaces anonymous profile ownership in steps 1 and 2. The profile table is empty. Keep its conditional writes and use the authenticated user ID for ownership. A browser cookie now identifies a revocable login session. Bind writes to the user shown in the tab so account changes cannot cross-write.

- Register a username and password, sign in on another device, sign out and reset a profile independently. Use a reserved internal email alias for Better Auth registration. Collect no email and offer no email recovery.
- Only expose registration, username sign-in, session inspection and sign-out. Keep secrets in the Worker. Never send login credentials to workflows. Require a session for personal reads and writes.
- Keep the judge route, tab-only sample, practice catalog and public demo discovery usable without signing in. Verify with separate browser contexts, including a stale tab and a new judge session.
