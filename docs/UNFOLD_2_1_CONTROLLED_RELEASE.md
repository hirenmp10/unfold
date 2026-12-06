# UNFOLD 2.1 controlled release record

## Decision

The owner reported a successful end-to-end run through the protected Codespaces HTTPS relay using build `d200122669cb7abf752867a8e9c60b98623b1507` and verifier `cdbc8908382f5917e37db4a6a129df7be79b80c4`. That run covered admission, authorization, discovery, live matching, consent, messaging, quiet hours and moderation. It removed three temporary accounts. VAPID was unavailable in that hosted run. The result satisfied the conditions for the previously authorized release on 6 December 2026.

| Item | Verified state |
| --- | --- |
| Beta production | `https://unfold-v2-beta.vercel.app` serves `d200122669cb7abf752867a8e9c60b98623b1507` from Vercel deployment `dpl_581EXjnqZyiEfEQazpvH9oFgPgkY`. All 200 tracked source files matched the hosted deployment's source digests. |
| Candidate | Application and migrations match tested commit `1f8db5be1073aeddf00d9a9ce2593211db7c4bc8`. Subsequent branch changes are verification tooling and documentation. |
| Rollback | Annotated `unfold-2.1-stability` points to `770d173a87f03566a63a44a49c2b306e67085ce8`. Its existing deployment is the app rollback reference. Leave the seven backward-compatible migrations in place during an application rollback after review. |
| Evaluator | `https://unfold-azure-one.vercel.app/demo` remains on `dpl_96U7CdTtdqi2tKiRpbQRZsgqqC7Y` at `da70bd416cafe877c92b25c84f4f623082c91746`. |
| Production admission | Supabase Auth reported signup disabled, anonymous sign-in disabled, email enabled, and Google disabled. The database invitation gate is active and the media bucket is private. |
| Expenditure | ₹0 additional. |

## Independent verification

- The quality workflow passed lint, TypeScript, the production build, 30 unit tests, database authorization, concurrency and 11 standard and evaluator browser cases. The full private-beta flow passed in Chromium, Firefox and WebKit. Both headed and headless WebKit passed matching, consent, live messaging, reopening and quiet hours with VAPID configured after the device-setup fix. The isolated gateway verifier passed role checks and removed all three temporary test accounts. [Quality](https://github.com/hirenmp10/unfold/actions/runs/47500385653) · [Full browser runs](https://github.com/hirenmp10/unfold/actions/runs/47500477120) · [Gateway and VAPID-enabled WebKit](https://github.com/hirenmp10/unfold/actions/runs/47500385430)
- Supabase applied the seven committed migrations `20261203000300` through `20261203000900` in order. Supabase recorded seven new application-time ledger versions, from `20261206051138` to `20261206051241`. All 12 preservation fingerprints matched the fresh production baseline after migration. The comparison covers accounts, profiles, preferences, matches, messages, portraits, gallery, storage objects, invitations, administrator privileges, journey progress and private bios. The profile comparison excludes the newly added `discovery_restricted` field, which was separately verified to be false on existing profiles. The baseline had six accounts and profiles, four matches, 12 messages, five private media objects, six invitations and one administrator. The private bucket and invite-only controls passed before and after migration.
- The pre-release Supabase security advisor reported service boundaries protected by RLS without public policies, 36 warnings for authenticated `SECURITY DEFINER` RPCs and one leaked-password-protection warning. The RPC warnings require function-level review and remain visible even for intentionally granted RPCs with internal ownership and role checks. SQL and browser tests exercised the critical ownership, moderation and disclosure boundaries. The leaked-password warning remains a provider configuration limitation for this invitation-only beta.
- The lockfile pins the patched lint-only `minimatch@11.0.10`. Full and production-only npm audits reported zero advisories. [Advisory](https://github.com/advisories/GHSA-3924-r96c-gp9w)

## Feature and feedback reconciliation

| Feedback | Candidate result |
| --- | --- |
| B01–B04, B21–B22 | PWA installation guidance, authenticated startup, session recovery, in-app alerts, quiet hours and badging are implemented. Automated desktop installation, session persistence, notification state and simulated badge checks passed. Physical installation, real provider delivery, and physical icon badges remain open. No signed native APK is distributed. |
| B05–B10 | Scoped Realtime, authoritative reconciliation, recovery and private-image retries passed synthetic tests. The reported load-dependent slowdown and original slow-network rendering conditions remain unconfirmed. |
| B11–B15, B29–B31 | Candidate navigation, settings, responsive layouts, reduced-motion support, scenarios, consumer copy and monochrome theme are implemented and tested at sampled widths. Repeat-use impact needs voluntary follow-up feedback. |
| B16–B19 | Hybrid ranking, explanations, Explore, Search, New, intention filters, Reconsider, Undo Pass and daily refresh passed synthetic checks. Live Gemini reranking remains unverified. |
| B20, B23–B28 | Authenticated logo routing, photo crop and replacement, consent invalidation, private gallery, and explicit bio editing and removal passed browser checks. |

The master specification also covers the Trust Centre, scoped report review, restrictions, appeals, audit records, voluntary feedback and moderator TOTP. Those candidate features passed isolated authorization and browser checks. Legacy administrator MFA enforcement remains available after enrollment. Automated image moderation, permanent-ban operations, staffed privacy and complaint procedures, legal readiness, and unrestricted signup remain open. [All 31 feedback items](BETA_FEEDBACK.md) · [Candidate features and measured evidence](UNFOLD_2_1_FEATURE_CANDIDATE.md) · [Privacy and legal readiness](PRIVACY_AND_LEGAL.md)

## Live provider status

- Live Gemini reranking is disabled on the released production deployment. The local hybrid ranking and in-app assistant fallback remain available. The Gemini key remains server-side in Vercel. The first production build stopped because the existing validator requires an empty provider selector for fallback mode. The released build used the empty selector and the identical source.
- Production has no VAPID configuration. In-app notification counts, alerts and quiet hours remain available. Provider push delivery and physical-device badges remain unverified.
- Google is disabled at Supabase Auth. Public and anonymous signup are disabled and the production database public-email flag is false. External SMTP, Turnstile and physical Android and iPhone installation remain unverified. Isolated GoTrue verification and recovery and branded TLS invitations were previously exercised. [Provider configuration](UNFOLD_2_1_PREVIEW_HANDOFF.md#exact-private-provider-configuration)

## Production acceptance

- The production Chromium smoke passed seven checkpoints. These covered anonymous and uninvited access denial, invited registration, discovery backfill and search, authenticated logo routing, browser restart and session-only cookies, persistent private bio, protected gallery reads, Realtime interest, mutual matching, independent scenario answers, mutual photo consent and withdrawal, messaging, typing, unread counts and offline reconnect.
- The first smoke run stopped on a stale bio-editor selector in the test harness. Its two synthetic accounts were deleted. The corrected run passed and deleted its two accounts. Login was denied after deletion, and all four synthetic invitations were removed. All 12 production data fingerprints matched the pre-release baseline again after cleanup. There were no accounts without profiles or invalid journey members.
- Five authenticated Chromium navigation samples per route yielded median TTFB of 148 ms for Home and 161 ms for Profile. Median DOMContentLoaded was 1,741 ms and 1,565 ms, respectively. These are bounded smoke measurements from one runner. No failed browser requests or WebSocket errors were recorded in the passing run. The deployment-scoped Vercel error and fatal log query returned no entries in the release window.
- The beta login and evaluator demo both returned HTTP 200. The evaluator's deployment and commit stayed the same. The stability deployment remains ready for rollback. Invite-only admission stayed in force. Additional expenditure was ₹0.
