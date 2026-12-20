# Radarix UX audit

Reviewed dashboard commit `f12c472` and the parallel onboarding screens separately on 20 December 2026. This is a usability inspection with reproducible browser journeys. No claim about student behavior or conversion rates is implied.

## Recommended journeys

- **Judge** → skip setup → Morning five → run once → inspect the merged sources → correct the held record → compare with the original → inspect or download JSON. Keep the workflow import available throughout.
- **Guest** → use Mira’s sample → see the fictional shortlist → inspect a recommendation → explore live discovery by choice → return to the same shortlist or exit the sample.
- **Student** → create an account or sign in → set graduation year and optional preferences → review storage and the selected scope → open a populated dashboard → choose synthetic or live → inspect evidence and deadlines → open the original posting where available.
- **Returning student** → recognize the active profile and last result → resume a saved search or explicitly start a fresh one. Distinguish server profile, tab history and expiring live results.

## Fix before the judging walkthrough

### 1. Keep the judge’s first action deterministic

**Reproduced on both browsers.** Start the sample, then follow Judge evaluation. The selector reads Morning five, but the primary action becomes Open saved run. Clicking it requested the preceding campus run ID and displayed 32 opportunities. The same route in a fresh tab put Run radar first. A judge can miss the five-record example, comparison and B-202 correction entirely.

[Campus persistence](../src/archive/api.ts#L232) feeds [the shared history](../src/archive/Archive.tsx#L210) and [the default submit action](../src/archive/Archive.tsx#L325). Keep history, but make the selected judge scenario the primary action. Label any secondary resume action with case, class and time. On the judge route, provide a clear return to the dashboard without adding a live search to the evaluation path.

**Pass when** a fresh tab, a tab after Mira, and a tab after a different judge scenario all offer Run Morning five as the default for that selection. Enter and click must agree. Opening a named saved result must issue only a read.

### 2. Explain whose numbers the student is seeing

**Reproduced.** A 2032 design student saw 48 discovered, 0 campus matches, 4 in review, 72 practice opportunities and a chart ending at 32 matches. The 2027 explanation followed five recommendations. The review count belongs to the reference workflow. Closing soon includes practice listings. The figures are individually defensible but answer different questions.

[Dashboard totals](../src/onboarding/Shortlist.tsx#L95) · [chart](../src/dashboard/Activity.tsx#L34) · [board](../src/dashboard/Board.tsx#L178)

Put the fixed 2027 cohort and simulation date beside the chart and review count. Label the personal total with the selected class. For zero campus matches, offer the available practice matches and a link to live discovery immediately. Keep the chart’s daily detail and the original evaluation unchanged.

**Pass when** a student can explain the 0 and 32 without opening a panel. A full outage, a partial feed, a missing snapshot and a genuine zero must each suggest the appropriate action.

### 3. Protect work when switching modes or using Back

**Reproduced.** Search for Monsoon in the expanded board, select Live, then Synthetic. The profile survives and the campus workflow does not run again, but the query, expanded board and position disappear. After returning from Live, open Review inbox and press browser Back. Both browsers left the dashboard for Live. The archive already closes its evidence panel on Back.

[Mode navigation](../src/DiscoveryMode.tsx#L22) · [board state](../src/onboarding/Shortlist.tsx#L80) · [drawer](../src/dashboard/Details.tsx#L20)

Restore local view state per tab and profile. Make Back close the top panel before it leaves the page. Return focus to its trigger. Keep search text and profile information out of shared links. Clear transient state on sign-out, sample exit and profile reset.

**Pass when** Back, Forward, Escape and the close control preserve the expected board context, and switching modes triggers no new paid work.

## Improve discovery in the next UI pass

| Surface and evidence                                       | Change and acceptance check                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Landing and onboarding](../src/onboarding/index.tsx#L307) | Distinguish the judge shortcut from the sample. Say which route uses fictional examples and where real postings are available. Keep both judge and sample login-free. Preserve the parallel account flow, including username rules and the 30-day profile notice.                                                                                                    |
| [Preferences](../src/onboarding/Setup.tsx)                 | On the parallel phone layout Continue began at 1,120 px and the final launch at 786 px. Keep the next step reachable with the keyboard open and optional fields skippable. Verify Back retains choices and signup errors focus the affected field.                                                                                                                   |
| [Mobile dashboard](../src/onboarding/Shortlist.tsx#L215)   | At 375 × 812, View all began at 970 px, Read briefing at 1,974 and Edit profile at 2,127. The top icon rail offers shortcuts, but touch users cannot rely on hover titles. Label Jobs, Review, History and Profile. Let Profile expose edit, sample and reset actions with clear confirmation. Move the best recommendation or a direct link above the mobile chart. |
| [Chart and board](../src/dashboard/Activity.tsx#L117)      | Give the tappable dates a visible cue and a keyboard-friendly date list for the 30-day view. Surface search before View all. Verify that company search combines with Campus, Practice and Closing soon, and that clearing an empty result returns to a populated list.                                                                                              |
| [Live entry](../src/discovery/ui/index.tsx#L345)           | Returning to Live put Discover at 740 px and Open last search at 815 px on an 812 px screen. Put a timestamped resume action first while valid. Distinguish a fresh search from a read and show expiry and region. Expired history must explain why a refresh is needed.                                                                                             |
| [Live results](../src/discovery/ui/Results.tsx#L406)       | A 25-lead fixture reached 8,596 px on mobile. The first role started at 1,054 px. Keep the coverage jump, collapse the repeated search form after success, and offer local search plus group shortcuts. Verify partial feeds, stale links, duplicates, exclusions and questions remain inspectable without counting them as confirmed.                               |
| [AI Fit](../src/discovery/ui/Fit.tsx#L113)                 | On a separate eligible Jobicy fixture the AI panel started at 974 px. Put Check fit next to supported roles, preselect that exact listing and disclose credit use before submission. Keep one shared editor. Explain unavailable descriptions or unsupported sources. Expanding a result or editing preferences must never initiate a check.                         |
| [Judge briefing](../src/archive/Briefing.tsx#L250)         | Why it fits and 2 sources started at 850 px, below the first phone screen. Put the decision and source evidence before repeated run controls. Point to the held question and digest. Keep comparison, decision counts, JSON and workflow import visible from the briefing.                                                                                           |
| [Review and history](../src/archive/Archive.tsx#L110)      | The judge’s save button started at 990 px. Give the held question and evidence priority over the next-scenario form. Explain that saving creates a new result. Show original and revised runs together with readable names, class and time. Keep raw IDs available on demand.                                                                                        |
| [Navigation](../src/discovery/ui/index.tsx#L37)            | Live’s Evaluation goes to /archive while the dashboard’s Judge evaluation goes to /judge. Name these destinations consistently and give the brand a home destination. Separate campus history, live searches and evaluation history by scope. Keep /probe a technical diagnostic outside student navigation.                                                         |

## Verification and sequencing

1. Resolve the shared onboarding header in an integration branch. Both branches changed it. Keep the parallel welcome, login and setup screens, and mount the shared mode control on the completed dashboard. Verify the final combined build separately.
2. Fix judge routing, cohort labeling and navigation state before visual work. Preserve the five-row contract, sample entry and explicit execution controls.
3. Restyle Live entry and results, then the briefing, reviewer and history views. Reuse the dashboard typography, compact controls and restrained color treatment. Keep the highest-priority actions ahead of decoration.
4. Recheck phone and desktop, keyboard-only use, reduced motion, blocked storage, interrupted runs, save conflicts and re-entry after expiry. Run a short observed walkthrough with someone unfamiliar with the product before judging.

**Evidence scope.** The local walkthrough used Chromium at 1440 × 900 and WebKit at 375 × 812. It captured 21 states per browser plus five parallel onboarding states on mobile. API requests were intercepted with local workflow output, test accounts and controlled discovery fixtures. The long-list and AI examples were separate fixtures. Positions are document coordinates, not analytics. None of the 47 captured states showed horizontal overflow or automated axe violations. These checks do not establish full accessibility. The 78 existing browser tests add coverage for failure, correction, comparison, auth, history and expiry paths. No production data, paid searches or new model calls were needed for this audit.
