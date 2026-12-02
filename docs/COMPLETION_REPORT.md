# UNFOLD completion report

## Implemented

- Adult declaration checked by Next.js and the Auth insert trigger. Email/password login, signup, logout, session protection and password recovery.
- Seven grouped onboarding screens with tab-local drafts, profile and preference editing, private photo upload and privacy settings.
- Up to three persisted explained recommendations per Asia/Kolkata day, mutual preference and cohort screening, pass, incoming interest and unique reciprocal matches.
- Two-party icebreakers and reusable scenario options with independent answers. Separately revocable photo sharing binds both yeses to current private object versions. Regular chat opens after the shared scenario or two independent skip choices.
- Supabase Realtime and persisted message history, unread counts, rate limits, report and block, connection history, a restricted moderation queue with action history, personal-data export and account deletion.
- Payment-free ₹199 monthly and ₹499 quarterly premium simulation, first-party product events, and aggregate engagement and report counts.
- 22 fictional dating profiles, two evaluator member accounts, and one restricted fictional moderator.

## Source layout and architecture

`src/app` contains Next.js routes, the HTTP API and auth callback. `src/components` holds reusable controls and application pages. `src/lib` and `src/services` contain shared types, validation and server integration. `supabase/migrations` contains PostgreSQL access rules and workflows. `scripts` contains fixture and test helpers, `tests` contains verification, and `docs` contains the submission material and actual screenshots.

The app uses strict TypeScript, React and Tailwind with Next.js App Router. Supabase Auth issues the session used for scoped PostgreSQL RPCs. The database controls eligibility, access and pair transitions. Only the Next.js server holds the service key for private Storage requests and identity deletion. Independent outgoing choices are stored per member.

## Install, configure and run

```sh
npm ci
npx supabase start
cp .env.example .env.local
npx supabase status
npm run seed:demo
npm run dev
```

Fill `.env.local` between `supabase status` and seeding. The runtime expects `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `APP_ORIGIN`. Set `NEXT_PUBLIC_ENABLE_DEMO=true` for evaluator access. `SUPPORT_EMAIL` provides a local or hosted support contact. `SUPABASE_DB_URL` and `ALLOW_DEMO_SEED` are maintainer-side setup only. Supabase applies the tracked migrations and creates the private bucket. The seed command creates versioned fictional accounts using Auth and stores the scripted illustrations in the bucket.

| Demo role | Login |
| --- | --- |
| Aanya | `aanya.unfold@example.com` |
| Kabir | `kabir.unfold@example.com` |
| Meera, scoped moderator | `moderator.unfold@example.com` |

Shared evaluator password is `UnfoldDemo2026!`. Start at `/demo` and open a separate browser session for the second person. See the [Demo guide](DEMO_GUIDE.md).

## Checks executed

Verification used PostgreSQL 17 with Supabase Auth, PostgREST, Storage, Realtime and a local email catcher. The one-command Supabase Docker boot was limited by workspace disk capacity. Chromium exercised the locally served Next.js production build. [Severity-ranked findings](AUDIT_REPORT.md)

| Check | Result |
| --- | --- |
| ESLint and TypeScript | Passed |
| Vitest | Passed, 9 tests |
| Next.js optimized production build | Passed |
| PostgreSQL | Passed, 62 assertions on fresh and upgraded databases |
| Concurrent PostgreSQL sessions | Four cases passed covering reciprocal interest, send retries, block/send and deletion/report ordering |
| Playwright against the production build | Passed, 5 tests including an authenticated WebSocket message, lost-response retry, consent revocation and local email recovery |
| Realtime Postgres Changes | Authenticated WebSocket delivery verified in Chromium and independently with the Supabase SDK |

Security checks exercised credential protection through direct Supabase Auth, staff privilege and cohort scoping, rejection of early scenario and photo actions, wrong-user read denials, direct private Storage access denial, two-person and revocable consent, cross-origin rejection, block enforcement and deleted-account login denial. Use the isolated hosted smoke checklist to validate provider-managed configuration.

## Deployment and candidate decisions

The 29 November handoff added the evaluator-only configuration, the operator rewind and preflight commands. This report retains the audit baseline evidence. [Latest submission evidence](SUBMISSION_READY.md) · [Hosted acceptance checklist](HOSTED_CHECKLIST.md)

The source is published on GitHub and the evaluator app is deployed on Vercel. The submission record links to both and records the latest hosted verification. The actual assignment form fields were checked and the written answers are in [Submission answers](SUBMISSION_ANSWERS.md). The form remains unsubmitted. Exact remote setup is in [Deployment](DEPLOYMENT.md).

Review the Asia/Kolkata daily cadence, weighting, persistence of passes, both-person skip rule, photo consent versions and pricing experiments. These proposed decisions are recorded in the [Decision log](DECISION_LOG.md). Review local limitations and production launch requirements in [Known limitations](KNOWN_LIMITATIONS.md) and [Privacy and legal](PRIVACY_AND_LEGAL.md).

For a future real-user pilot, validate the onboarding burden and recommendation coverage with opt-in participants. Establish operator and moderation staffing, age assurance, production data-retention policies and independent review before launch. Test premium interest separately from paid willingness.

## Submission checklist

- [x] Local application, database migrations, seed, demo accounts and source checks.
- [x] Product and business strategy, legal research, architecture, interview materials and disclosures.
- [x] Draft answers matched to the actual eLitmus submission form.
- [x] Verify the dedicated Supabase project, Vercel production deployment and GitHub source.
- [x] Verify the deployed URL, production Auth settings, evaluator sign-ins and private portrait access. Full email recovery and ordinary member uploads were exercised in the standard local setup.
- [ ] Enter the exact links, proofread the written answers and submit using the candidate’s own details.
