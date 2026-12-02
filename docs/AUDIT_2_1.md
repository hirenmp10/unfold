# UNFOLD 2.1 logic and regression audit

Audit date: 3 December 2026 IST. Candidate branch: `unfold-v2.1`. The last verified live beta commit is `bb544c67f0de29ff2dd85758163d7d21a88f817b`. The live evaluator remains separate on `main`. This audit used local production builds and a disposable local database for writes. The production checks used public reads, deployment metadata and aggregate database counts.

See [the individual tester issues](BETA_FEEDBACK.md) for the feedback trace. The audit covers existing features and the in-flight 2.1 candidate. Provider provisioning and visible product changes that need owner approval remain gated.

## Functional scope

The 34 inspected surfaces below are counted once each. Inspection includes code and workflow review. The evidence column identifies which paths were executed.

| Group | Surfaces | Evidence |
| --- | --- | --- |
| Access (7) | Invitation issue and revoke, email registration, email login, persistence and renewal, logout and switching, recovery, account deletion | Two local Chromium configurations, beta browser journey, dedicated restart and renewal harness, and scoped SQL. Recovery delivery went to the local mail service. |
| Discover (5) | Eligibility, daily curation, compatibility explanation, candidate search, pass and undo | Browser coverage for the established screen and independent SQL coverage for the new endpoints. |
| Journeys (6) | Incoming interest, reciprocal match, answer privacy, photo consent, consent withdrawal, connection end | Two independent browser sessions, SQL assertions, and the race suite. |
| Conversation (5) | Message send, retry idempotency, typing, notification activity, unread count | Browser journeys, SQL authorization, and concurrent duplicate-send verification. |
| Profile and safety (7) | Onboarding, editing and bio, portrait upload, private gallery, block, report, moderator restriction | Local browser tests and SQL denial checks. |
| Shell and integrations (4) | Responsive shell and theme, PWA and offline fallback, Studio, complimentary Plus | Current public hosted smoke, local production builds, and browser assertions. Real external generation was not rerun. |

Workflow topology: `src/app` resolves pages and hosts same-origin API handlers. Zod validates every operation payload in `src/lib/schema.ts`. Supabase Auth checks the request identity, PostgreSQL enforces eligibility and state transitions, and private Storage serves media through the version-checked Next.js routes. Client components reconcile via RLS-scoped Realtime events and authoritative API reads. The evaluator uses its own mode, Supabase project and Vercel alias.

## Defects and corrections

| ID | Severity | Reproduction and root cause | Correction and test |
| --- | --- | --- | --- |
| AUD-01 | High | A signed-in logo used the public root. The beta manifest also started at the public landing page. Cookie persistence relied on library defaults. | Member-aware logo target, protected PWA start, explicit 30-day remembered cookie policy and session-only alternative. Beta credentials use HttpOnly cookies. Verified logo and root routing, restart, renewal, switch, explicit logout and cookie attributes. |
| AUD-02 | High | Provider transport failures and 5xx could reach the same branch as absent credentials. In chat that can produce an incorrect revoked state. | Preserve real 401, distinguish temporary provider unavailability, and bound browser API waits. Reconnect uses authoritative reads. The local offline and resume tests exercise recovery. |
| AUD-03 | High | Connections, message lists and notification pages kept stale snapshots or relied on periodic or manual refresh. | One RLS-scoped account revision channel per shell and targeted reconciliation, with visibility and online triggers. Database events carry only the member key and an opaque revision. SQL verifies row isolation. Browser tests exercise independent sessions. |
| AUD-04 | High | An early Discover page could freeze an empty Bengaluru-day set. | Backfill unused daily slots as new members become eligible under a per-viewer transaction lock. Existing eligible/daily/pair limits remain in effect. Browser and SQL regressions cover the empty-to-eligible transition. |
| AUD-05 | Medium | Notification rows sorted by match creation time even for a newer message or completed scenario. Read receipts could register while the tab was hidden. | Use latest message time and recorded scenario completion for new activity. Derive a count independently of the bounded list. Only mark messages as read in a visible tab. SQL verifies counts and block removal. |
| AUD-06 | Medium | A private image error persisted for that source. Saving a bio replaced edits typed while the save was in flight. | Retry private images once plus on reconnect. Keep newer edits while confirming the saved server value. Playwright injects a failed image request and verifies recovery, reload persistence, and owner-only access. |
| AUD-07 | Medium | The draft discovery SQL referenced the wrong event owner column and needed a bounded search contract. | Use the actual event actor, an indexed rate limit, eligibility rechecks, capped results, and cursor pagination. Tests cover catalog ranking, low-score Explore, private search, and pair-locked Undo Pass. The new modes remain behind APIs under the design freeze. |
| AUD-08 | Critical dependency advisory | npm reported one Windows command-injection advisory in development-only `cross-spawn` 7.0.6, propagated through 15 dependency paths. The production-only audit had zero findings. | Updated the compatible lockfile resolution and verified installed version 7.1.2. The final full and production lockfile audits report zero advisories. |

## Change inventory

- `src/proxy.ts`, `src/lib/session-cookies.ts`, `src/lib/supabase-server.ts`, `src/services/pages.ts` and `src/services/operations.ts` retain authenticated routing, distinguish Auth availability, and enforce the cookie policy. `src/app/manifest.ts` changes PWA launch behavior.
- `src/lib/browser.ts` and `src/components/account-refresh.tsx` reconcile account state. The Realtime client receives a short-lived access token through a same-origin, no-store request. Refresh credentials stay on the server-managed cookie boundary.
- `src/components/{auth,shell,connections,journey,beta-tools,profile,beta-profile}.tsx` and `src/components/private-image.ts` update the existing controls and data flows. The Remember me control was already present in the frozen in-flight candidate. The audit changes neither stylesheet.
- `supabase/migrations/20261203000100_beta_discovery.sql` and `20261203000200_beta_sync_scenarios.sql` add ranking APIs, account revisions, bounded search, unread counts and a scenario catalog. Existing journeys retain their assigned scenario. The evaluator continues using its original scenario set.
- `src/lib/{model,schema}.ts` and `src/services/beta-ai.ts` define the eligibility-scoped APIs and explicit consent for one provider rerank of anonymous compatibility factor rows.
- `package-lock.json` fixes the development dependency. `tests/e2e/beta.spec.ts`, `tests/unit/session-cookies.test.ts` and `tests/integration/beta-boundaries.sql` add regressions.

## Verification and limits

The fixture database exposed only reserved example-domain identities before beta admission testing. Both new migrations applied after an existing fixture baseline. SQL tested eligibility, authentication, transaction behavior and access boundaries, including a read denied by Realtime RLS. The concurrency suite verified a single mutual match, a single persisted message after duplicate sends, denial after blocking, and denial after deletion preparation. Secret scanning used redacted results.

Conventional registration and the evaluator run against the disposable stack. The same production-only participant data is never copied into this stack. The Vercel check inspected the live deployment metadata and grouped runtime warnings and errors for a 50-minute retained window. The query returned no groups. This window does not cover historical tester incidents.

The audit does not exercise production Auth writes, invite creation, member changes, production recovery messages, or the mutating hosted evaluator suite. Firefox and WebKit were blocked by the workspace disk limit. Physical Android and iPhone installation and OS badges remain unverified. Live Web Push, new visible discovery controls and photo crop UI are out of the frozen application. Public registration requires owner approval and separately verified email, abuse controls, moderation and operating procedures.

A production release requires explicit approval. Roll back code to the pre-audit release tag. The forward migrations are additive and keep older API shapes. If rollback must also restore prior database behavior, restore the pre-audit function definitions in a new forward migration. Preserve participant rows and consent history rather than resetting the database.

## Visual regression

Before audit edits, the candidate source tree was archived, excluding ignored files. The frozen and corrected versions were subsequently built with matching beta options. Both were rendered against the same synthetic fixture, with fonts loaded and animations disabled.

All **33 of 33 screenshot pairs** were pixel-identical. This covers 11 pages at 390, 768, and 1440 px. The stylesheets are byte-identical to the pre-audit source. Representative captures and the complete per-pair changed-pixel counts are included. [Before mobile login](screenshots/audit-2.1/before-mobile-login.png) · [After mobile login](screenshots/audit-2.1/after-mobile-login.png) · [Before desktop profile](screenshots/audit-2.1/before-desktop-profile.png) · [After desktop profile](screenshots/audit-2.1/after-desktop-profile.png) · [Measurements](screenshots/audit-2.1/measurement.json)

## Performance

Each median below uses five warmed Chromium navigations at 390 px with the HTTP cache disabled. The frozen and corrected production builds shared the local QA provider and the same synthetic member. DCL means DOMContentLoaded. Times are milliseconds.

| Route | Before TTFB | After TTFB | Before DCL | After DCL |
| --- | ---: | ---: | ---: | ---: |
| Signed-in Home | 56 | 57 | 162 | 147 |
| Signed-in Profile | 51 | 54 | 128 | 141 |

A separate production public baseline measured landing DCL at 88 ms normal and 215 ms throttled, and login DCL at 178 ms normal and 227 ms throttled. Throttling used Chromium's 150 ms added latency and 200 kB/s download emulation. Production kept serving the original release, so these public values are baseline observations only. The local changes produced mixed timings. The measurements do not establish a production scalability improvement.

## Production preservation

The public beta login and separate evaluator demo both returned HTTP 200. Before and after the local audit, read-only beta aggregates showed six identities and profiles, one match, eleven messages, six private storage objects and six invitations. The invitation gate stayed active. Both production releases and their corresponding remote branch heads stayed on their original commits. Additional expenditure was ₹0.

## Final test ledger

| Automated group | Passed | Failed | Skipped or blocked |
| --- | ---: | ---: | --- |
| Vitest | 18 | 0 | 0 |
| Chromium ordinary build | 6 | 0 | 1 evaluator-only case |
| Chromium evaluator-only build | 5 | 0 | 0 |
| Chromium beta journey, including reconnect and restriction | 1 | 0 | 0 |
| Chromium public hosted smoke | 1 | 0 | 0 |
| **Unit and browser totals** | **31** | **0** | **1 mode skip, passed in evaluator mode** |

The two rollback-protected SQL suites, four concurrency checks, the Chromium persistent-profile harness, and all 33 screenshot comparisons also passed. Lint, TypeScript, and production builds passed. Chromium reopened a remembered profile, renewed a deliberately expired synthetic session, showed the public offline page, and authenticated again after reconnect. Another tab lost access on logout, and the synthetic administrator routed to moderation after switching accounts. The in-browser beta test also intercepted a real private image request and verified automatic retry.

Earlier attempts exposed a disposable PostgREST schema-cache refresh requirement, a disk exhaustion during a browser download, and a test that had not scrolled its lazy-loaded image into view. The final Chromium reruns passed after correcting those conditions. Firefox and WebKit remain blocked in this workspace. Physical devices, production state-changing verification and background Push remain outside the executed test matrix.

Read-only Supabase Advisors reported two security warnings, for authenticated execution of a security-definer function and leaked-password protection. It also returned three informational items, for an RLS-enabled table with no policy, an unindexed foreign key and an unused index. These are advisories on the existing deployment. The candidate's own-row checks, activation gate and authorization regressions were verified locally.
