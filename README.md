# UNFOLD

**Discover the person, not just the profile.** UNFOLD is an adult-only dating web application for early-career professionals, starting in Bengaluru. It tests whether a few explained introductions and one shared conversation activity can make dating feel more intentional.

Discovery offers up to three photo-private profiles per Bengaluru calendar day. Both people can answer an icebreaker and a scenario independently. Their answers appear after both respond. They can choose to open regular chat without sharing photos. Sharing requires separate, revocable permission from both people.

## Screenshots

Captured on the live deployment during the hosted Chromium run. Discovery uses fictional evaluator data.

![UNFOLD desktop landing](docs/screenshots/landing.webp)

[Mobile landing](docs/screenshots/mobile.webp) · [Discovery](docs/screenshots/discover.webp) · [Mobile journey](docs/screenshots/journey-mobile.webp) · [Before and after gallery](docs/UI_REDESIGN.md)

## Private beta branch

For the isolated invitation workflow, provider settings, test scope and deployment status, see the [private beta operations guide](docs/PRIVATE_BETA.md). The public demo link below belongs to the evaluator release.

The [2.1 feature candidate](docs/UNFOLD_2_1_FEATURE_CANDIDATE.md) includes the synthetic verification record, measured timings and before-and-after screenshots.

## Run locally

Use Node.js 24, npm, Docker and the PostgreSQL client for SQL tests.

```sh
npm ci
npx supabase start
cp .env.example .env.local
npx supabase status
```

Copy the local API URL, publishable or legacy anon key, and service-role or API secret key from Supabase status into `.env.local`. Use the local Postgres connection string in `SUPABASE_DB_URL` and keep `APP_ORIGIN=http://localhost:3000`. Supabase applies the migrations on first start. Run `npx supabase migration up` for unapplied migrations in an existing local stack.

```sh
npm run seed:demo
npm run dev
```

Open http://localhost:3000/demo and use two separate browser sessions. The fictional demo roster starts with 22 dating profiles and a restricted moderator.

| Role | Email | Demo password |
| --- | --- | --- |
| Member A | `aanya.unfold@example.com` | `UnfoldDemo2026!` |
| Member B | `kabir.unfold@example.com` | `UnfoldDemo2026!` |
| Moderator | `moderator.unfold@example.com` | `UnfoldDemo2026!` |

Use `npm run seed:demo -- --reset-journey` to restore the Aanya–Kabir walkthrough while keeping the sign-ins, portraits, unrelated conversations and reports. Use `npm run seed:demo -- --reset` for a full restore of tagged fictional fixtures. Use a dedicated Supabase project for hosted evaluation. See [Demo guide](docs/DEMO_GUIDE.md).

## Stack and structure

Next.js App Router and React use strict TypeScript, Tailwind CSS, a shadcn-style Radix Button, Lucide icons and Motion. Zod validates Next.js route payloads. Supabase supplies PostgreSQL, Auth, private Storage and Realtime. SQL stores the recommendation set, filters, state transitions and authorization.

```text
src/app/           Next.js pages, API and auth callback
src/components/    Product views and accessible UI controls
src/lib/           Session clients, validators and shared types
src/services/      Server-side HTTP and application operations
supabase/          Supabase CLI configuration and SQL migrations
scripts/           Fictional seeding and SQL verification
tests/             Vitest, PostgreSQL and Playwright suites
docs/              Product, engineering, deployment and interview material
.github/workflows/ Continuous integration
```

## Checks and deployment

[Production evaluator entry](https://unfold-azure-one.vercel.app/demo) opens the hosted demo. Start as Aanya, then open a separate browser profile or private window for Kabir. Use Meera to review fictional reports.

```sh
npm run check
npm run check:deploy
npm run verify:evaluator
npm run test:db
npm run test:concurrency
npx playwright install chromium
npm run test:e2e
```

`npm run check` runs lint, TypeScript, Vitest and a production build. SQL assertions use an isolated database and run in a rolled-back transaction. The concurrency suite creates and removes two fictional identities in the same test project. Playwright expects freshly seeded demo accounts and local email confirmation disabled. Restore the pair before rerunning the journey. The optional evaluator-only build keeps the public demo entry and closes the web signup route. Hosted tests use a separate ignored `.env.evaluator.local` file.

The hosted Chromium suite passed the two-user journey, private media and Realtime checks, moderation, the evaluator registration boundary, and keyboard and responsive checks at 360, 390, 768, and 1440 pixels. Supabase independently confirmed that public signup and anonymous sign-ins are disabled, email sign-in is enabled, and the production origin and both callback destinations are accepted. Desktop and mobile landing captures are attached to the run. [Hosted test run and screenshots](https://github.com/hirenmp10/unfold/actions/runs/46862649848)

[Submission record](docs/SUBMISSION_READY.md) summarizes the project and its verification status. [Deployment](docs/DEPLOYMENT.md) covers setting up Supabase, GitHub and Vercel. [Audit report](docs/AUDIT_REPORT.md) lists findings, fixes and verification. [Completion report](docs/COMPLETION_REPORT.md) records the original audit and setup. [Known limitations](docs/KNOWN_LIMITATIONS.md) lists operating constraints and launch gaps. [Submission answers](docs/SUBMISSION_ANSWERS.md) follows the actual eLitmus form prompts.

This repository was AI-assisted. Candidate review of product choices is pending. See [Third-party disclosures](docs/THIRD_PARTY_DISCLOSURES.md) and [Decision log](docs/DECISION_LOG.md).
