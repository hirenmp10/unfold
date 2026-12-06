# UNFOLD 2.1 controlled release record

## Decision

Production promotion remains blocked on the exact-build hosted verification. The owner authorized promotion once essential checks pass. On 6 December 2026 the existing Codespace endpoint returned HTTP 404 to an independent request. An earlier request redirected to GitHub port sign-in. The connected GitHub account returned HTTP 403 when attempting to access that Codespace. The owner previously confirmed Chrome sign-in and recommendations on the earlier preview build. That observation and local CI exercise separate gates.

| Item | Verified state |
| --- | --- |
| Beta production | `https://unfold-v2-beta.vercel.app` serves stability source `770d173a87f03566a63a44a49c2b306e67085ce8`. The alias resolves to `dpl_6NXueHLXkKbgDySTmKXtqDzfuKva`. |
| Candidate | Application and migrations match tested commit `1f8db5be1073aeddf00d9a9ce2593211db7c4bc8`. Subsequent branch changes are verification tooling and documentation. |
| Rollback | Annotated `unfold-2.1-stability` points to `770d173a87f03566a63a44a49c2b306e67085ce8`. Its existing deployment is the app rollback reference. Leave the seven backward-compatible migrations in place during an application rollback after review. |
| Evaluator | `https://unfold-azure-one.vercel.app/demo` remains on `dpl_96U7CdTtdqi2tKiRpbQRZsgqqC7Y` at `da70bd416cafe877c92b25c84f4f623082c91746`. |
| Production admission | Supabase Auth reported signup disabled, anonymous sign-in disabled, email enabled, and Google disabled. The database invitation gate is active and the media bucket is private. |
| Expenditure | ₹0 additional. |

## Independent verification

- The quality workflow passed lint, TypeScript, the production build, 30 unit tests, database authorization, concurrency and 11 standard and evaluator browser cases. The full private-beta flow passed in Chromium, Firefox and WebKit. Both headed and headless WebKit passed matching, consent, live messaging, reopening and quiet hours with VAPID configured after the device-setup fix. The isolated gateway verifier passed role checks and removed all three temporary test accounts. [Quality](https://github.com/hirenmp10/unfold/actions/runs/47500385653) · [Full browser runs](https://github.com/hirenmp10/unfold/actions/runs/47500477120) · [Gateway and VAPID-enabled WebKit](https://github.com/hirenmp10/unfold/actions/runs/47500385430)
- All seven pending migrations, `20261203000300` through `20261203000900`, were rehearsed cumulatively on a disposable stability-schema database. All 12 synthetic before and after fingerprints matched. Production currently has the eleven expected migrations through `beta_sync_scenarios`; the seven candidate migrations remain pending. A fresh read-only production baseline captured the same 12 categories with six accounts, six profiles, two matches, 12 messages, five private media objects, six invitations, one moderator, zero accounts without profiles and zero invalid journey members. No rollout or production synthetic cleanup occurred.
- The Supabase security advisor reported service boundaries protected by RLS without public policies, 36 warnings for authenticated `SECURITY DEFINER` RPCs and one leaked-password-protection warning. The RPC warnings require function-level review and remain visible even for intentionally granted RPCs with internal ownership and role checks. SQL and browser tests exercised the critical ownership, moderation and disclosure boundaries. The leaked-password warning remains a provider configuration limitation for this invitation-only beta.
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

- Vercel shows a production-only sensitive Gemini key and configured provider variables. The isolated candidate passed deterministic hybrid ranking, a simulated provider permutation, candidate eligibility, opt-in, quota, and fallback. The protected test environment has no independently accessible authorized Free-tier Gemini key. Live candidate reranking remains open.
- Preview VAPID was generated and loaded in isolated verification. Provider-issued browser subscriptions and delivery on physical devices remain open. Production has no VAPID variables, and in-app alerts remain available.
- Isolated GoTrue email verification, password recovery and branded TLS invitations passed. External senders, Google OAuth and Turnstile have preparation instructions. Live provider tests and public registration remain open. [Private provider configuration](UNFOLD_2_1_PREVIEW_HANDOFF.md#exact-private-provider-configuration)

## Single owner action for the essential gate

Run this from the existing Codespace checkout on the verification branch.

```bash
git pull --ff-only && bash scripts/start-protected-preview.sh
```

The launcher stores private state in the ignored, owner-only `.unfold-preview/` directory. It automatically imports complete legacy state when available. If the temporary state has disappeared, it uses a separate synthetic Supabase stack, leaving the previous database intact. The command builds the exact candidate, verifies the forwarded HTTPS origin and removes its temporary verification accounts. Share only the built commit, status and cleanup lines. Production authorization is already recorded. [Hosted verification and device procedure](UNFOLD_2_1_HOSTED_VERIFICATION.md)
