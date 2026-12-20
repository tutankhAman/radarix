# Student accounts and guest access

## Current design

The first plan used a per-browser cookie as the sole profile owner. The project owner chose Better Auth accounts before launch so two people sharing a device can sign out and use different profiles. A second device can sign in to the same account.

- The [username plugin](https://better-auth.com/docs/plugins/username) authenticates students. Registration uses a reserved internal email alias under `students.invalid` because the plugin extends email and password signup. Radarix collects no email. There is no email recovery. Choose a unique password and save it.
- The Worker exposes only registration, sign-in and sign-out under `/api/auth/`. Better Auth handles password hashing and session cookies. The session lasts seven days. Sign out before leaving a shared computer.
- `GET /api/profile` returns the signed-in account and its saved preferences, or null for guests. PUT and DELETE require a valid session, the account ID shown in the tab and a matching revision. The session determines the owner. The account ID alone grants no access. Profile writes reject other origins, enforce size and schema limits and use a rate limiter.
- **Reset profile** deletes preferences. The account remains available. Preferences expire 30 days after a save. Expired rows become unreadable and a subsequent write removes them. The browser stores campus listing IDs and status by revision. Another device can show practice results immediately and run the campus workflow on request. Search history stays in the tab.
- Browser-only profiles from the earlier release are never imported into an account automatically. On first setup, choose **Review local profile** and save changes to transfer your preferences. Clear site data on a shared device to remove legacy copies.
- The judge route runs the fixed synthetic workflow without an account. Sample edits stay in the tab. Live discovery accepts graduation year and search region. The browser uses preferences to order roles within screening groups. Fit starts with saved skills and field. Edits in Fit do not change account preferences. AI calls remain opt-in. The scheduled synthetic digest is unchanged.

## Local Worker setup

Use the [Better Auth Cloudflare guide](https://better-auth.com/docs/guides/cloudflare). Generate a private `BETTER_AUTH_SECRET` with at least 32 random bytes, keep it in the ignored local environment and provision a separate deployment secret with Wrangler. Never commit either value. Apply migrations before testing accounts.

```sh
bunx wrangler d1 migrations apply sprout-radar-archive --local
bun run build
bun run preview
```

In another terminal run `bun run dev --mode worker`. By default, `bun run dev` forwards registration, sign-in and profiles to the deployed API.

To test local account changes while keeping demo workflows available, set `RADARIX_LOCAL_ACCOUNTS=true` in the ignored `.env.development.local` file. After the migrations and build above, run `bunx wrangler dev --local --port 8791` alongside `bun run dev`. This routes only accounts and profiles to local D1. Local accounts are separate from deployed accounts. Remove the setting and restart Vite to reconnect to deployed accounts.

## Verification

The integration tests exercise Better Auth with D1, session revocation, wrong passwords, stale updates, expiry, account isolation, all seven cohorts and conflicting evidence. Browser tests cover student entry, guest evaluation, sample exit, keyboard navigation, preference ordering and Fit prefill. A real preview check should include a second browser, signed-out discovery, a synthetic run and a live search.
