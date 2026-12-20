# First visit and personal shortlist

1. Open `/` to choose setup, a fictional sample or the [fixed evaluation](https://sprout-radar-probe.tutankhaman.workers.dev/judge). The sample uses Mira, class of 2027, internships, TypeScript, Python and SQL. It launches directly. The five-row judge case remains the default at `/judge`.
2. Collect graduation year, optional first name, field of study and city. Offer types, role interests, work modes and skills, including custom skills. Empty groups mean no preference.
3. Review the profile, edit any section, then launch. Only explicit launch or refresh starts the campus workflow. Show the existing Xpectrum progress view. Send only the fixed case and request ID in the body.
4. Show a simple shortlist with source and reasons. Keep the dashboard redesign separate. The published campus workflow evaluates its fixed 2027 profile. A browser filter can narrow its shortlist to explicitly compatible graduation years. Never promote held, expired, duplicate or excluded listings or pass off fixed scores as personal scores.
5. A second collection of 72 fictional opportunities covers all supported years and every offered role, type and work mode. Keep its provenance visible even when Xpectrum fails. Rank compatible items by preferred role, type, skill, field, location and work mode. Show alternatives with unmet preferences when no exact match exists. These are illustrative results for the fixed simulation date.
6. Store a validated profile and minimal campus shortlist references on this device. Edit locally, cancel, reset or revisit without starting a paid run. Keep the sample independent. If storage is unavailable, continue in memory. The existing daily workflow retains its fixed evaluation profile.

## Boundaries and checks

- The onboarding component owns drafts, navigation and invocation state. The profile module owns validation and persistence. The catalog and pure matching functions own coverage and ordering. No changes to evaluation policy, scheduled runs or live discovery data.
- Verify every year and preference dimension, a rare combination, ranking stability, refresh, reset, no credential or profile leakage, interrupted requests, sample entry, keyboard navigation and narrow layouts. Run all existing suites and exercise the deployed workflow.

## Who can see a profile?

Each browser profile has one personal setup per site in `localStorage`. Anyone sharing that browser profile can see it. Use **Reset profile** and **Forget profile** before leaving a shared computer. Clearing site data removes the setup. Localhost and the deployed app have separate storage.

The fictional sample uses `sessionStorage` in the current tab. **Exit sample** returns to the personal setup if one exists. A pending request ID also survives reloads in that tab so a retry can reuse it.

D1 stores synthetic workflow results. Onboarding sends no personal fields to D1 or Xpectrum. There is no account sync or personalized daily delivery. Supporting both would require student identity and access controls for saved profiles.
