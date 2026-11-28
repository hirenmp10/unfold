# Testing

| Suite | Command | Coverage |
| --- | --- | --- |
| Unit and component | `npm test` | Adult boundary in IST, invalid dates, declarations, recent recovery proof, input safety, and accessible feedback |
| PostgreSQL | `npm run test:db` | Scoring and missing values, direct Auth insertion guard, candidate filtering, privacy projections, idempotent matches, journey answers, photo consent and withdrawal, raw message RLS, blocking, retry identifiers, moderation privilege, server-only deletion preparation and report redaction |
| Concurrent PostgreSQL sessions | `npm run test:concurrency` | Reciprocal interest, repeated send, block/send ordering, deletion/report ordering |
| Browser | `npm run test:e2e` | Responsive navigation, theme, signup and onboarding draft, deletion, explanation, two-party guided journey, image upload and version checks, provider credential protection, delayed revocation response, Realtime, lost-response retry, reporting, blocking, premium and moderator access |
| Source/build | `npm run check` | ESLint, TypeScript, Vitest and production compilation |

Playwright uses Chromium and two isolated browser contexts. Run against a disposable local database with an unmodified seed. If specifying a separately running server, set `E2E_BASE_URL`. For an existing Chromium binary set `PLAYWRIGHT_CHROMIUM_PATH`. Reseed after any run that modifies fixtures. Set `E2E_MAILPIT_URL=http://localhost:54324` to exercise local password recovery and `E2E_ASSERT_REALTIME=true` to require a WebSocket change event. Set `E2E_PRODUCTION=true` after building to run against `npm run start`.

SQL tests require `psql` on the developer machine and use `SUPABASE_DB_URL`, read from `.env.local` if present. The SQL suite uses fixture inserts and rolls back. The concurrency suite briefly commits two random fictional identities and removes them in cleanup. Run it on an isolated database because other same-city eligible users could affect expected candidates. For a CLI container, `docker exec -i supabase_db_unfold psql -X -U postgres -v ON_ERROR_STOP=1 < tests/integration/database.sql` also works.

GitHub Actions provisions a disposable Supabase stack and uses Chromium to run the production suite, including recovery and Realtime checks. See the audit report for results from this workspace.

After hosting, verify that HTTPS redirects, email callbacks, cookies, socket upgrades and private media behave with the hosted origins. Use separate browser sessions, the Demo Guide and the production smoke steps. Inspect age rejection and RLS against the isolated evaluator project. Preserve actual results in the completion report.
