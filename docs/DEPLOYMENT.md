# Deployment and evaluator handoff

UNFOLD uses a personal GitHub repository, a dedicated Supabase project and a Vercel production project for the eLitmus evaluation. Keep all three under accounts you control. Use Node 24, run `npm ci` from the repository root, and keep secrets in provider settings and ignored local env files.

The current production origin is https://unfold-azure-one.vercel.app. Reuse the dedicated project already connected to Vercel. The hosted preflight accepts migration records by repository version or by matching the name and complete SQL when the Supabase connector generated the timestamps. Do not reapply these migrations based on the timestamp difference alone.

For a Vercel deployment with the Supabase Marketplace database variables, use `sh scripts/seed-vercel-evaluator.sh verify && npm run build` as a one-off deployment override. Use `seed` only on an unseeded project or `reset-journey` after a shared hosted test. The script uses the existing server-side database credentials and verifies TLS against the Supabase root certificate. Keep the normal project build command unchanged.

## 1. Publish the source to GitHub

1. Create an empty repository under your personal GitHub account. Choose public visibility, or grant the eLitmus reviewers access to a private repository. A private organization repository is incompatible with Vercel Hobby Git deployment. [Vercel Git deployment rules](https://vercel.com/docs/git)
2. On the terminal where you control your GitHub account, authenticate with `gh auth login --hostname github.com --web`. If an expired environment token overrides your login, unset `GH_TOKEN` and `GITHUB_TOKEN` in that shell first. Confirm `gh auth status --hostname github.com`.
3. Run `git status --short`, `git diff --check` and `git ls-files '.env*'`. The environment listing should only contain `.env.example`. Connect the destination and push `main`.

```sh
git remote add origin https://github.com/YOUR-ACCOUNT/YOUR-REPOSITORY.git
git push -u origin main
```

Vercel Hobby can require a Git commit associated with the connected project owner. The implementation commits identify Codex as the author. If using the Git integration on Hobby, add a release commit using your GitHub-verified email or exact GitHub noreply address and push it before importing. This preserves the original author history and the AI disclosure.

```sh
git -c user.name="YOUR GITHUB NAME" -c user.email="YOUR GITHUB VERIFIED EMAIL" commit --allow-empty -m "Release UNFOLD evaluator build"
git push origin main
```

[Vercel's commit author requirements](https://vercel.com/docs/deployments/troubleshoot-project-collaboration)

## 2. Prepare a dedicated Supabase project

1. In Supabase, create a fresh project for evaluation with no real member accounts. Set a database password in the dashboard and store it in your password manager. Record the project reference from the project settings. Choose a suitably located region and verify plan eligibility. Keep real-user projects, data and keys separate.
2. From the repository root, authenticate interactively, link the exact evaluator project and apply the migrations. Confirm all repository versions appear in the remote column. The migrations create the app schema, grants, RLS, registration and credential triggers, the private `private-profile-media` bucket and the `messages` Realtime publication entry.

```sh
npx supabase login
npx supabase link --project-ref YOUR_EVALUATOR_PROJECT_REF
npx supabase db push
npx supabase migration list
```

3. From the project's **Connect** dialog, copy the direct Postgres connection string or the **Session pooler** string on port 5432 if your network lacks IPv6. Use the matching project reference and add `sslmode=require` or stronger. URL-encode special characters in the password portion. In **Settings → API Keys**, copy the publishable key and a server-only secret key. A legacy anon and service-role pair is also supported. [Supabase CLI](https://supabase.com/docs/reference/cli/introduction) · [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)
4. Create the ignored evaluator file locally and set the values privately. Keeping this file separate preserves `.env.local` for development.

```sh
umask 077
cp .env.example .env.evaluator.local
chmod 600 .env.evaluator.local
```

| Variable | Set locally in `.env.evaluator.local` |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project API origin `https://YOUR_PROJECT_REF.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Project publishable key or legacy anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Project server-side secret key or legacy service-role key |
| `SUPABASE_DB_URL` | Matching direct or session-pooler connection string with TLS |
| `SUPABASE_EVALUATION_PROJECT_REF` | The exact dedicated project's reference |
| `ALLOW_DEMO_SEED` | `true` to opt in to fixture operations against this project |
| `NEXT_PUBLIC_ENABLE_DEMO` | `true` |
| `NEXT_PUBLIC_EVALUATOR_ONLY` | `true` |
| `APP_ORIGIN` | The canonical Vercel production HTTPS origin. Set this before running the hosted env check. |

5. Seed the accounts and run the read-only database check. Seeding uses the Admin API to confirm fixture accounts without sending mail. Run these commands in a separate shell if your usual shell already exports Supabase variables, since the shell takes precedence over the file.

```sh
node --env-file=.env.evaluator.local --import tsx scripts/seed-demo.ts
node --env-file=.env.evaluator.local --import tsx scripts/verify-evaluator.ts
```

6. In Auth, retain the email/password provider for demo sign-in, disable public signups and anonymous sign-ins for this project, and keep the minimum password length at 10 or above. The web evaluator-only flag complements these provider settings. Keep the bucket private and avoid broad policies on `storage.objects`.
7. Enter the canonical Vercel origin as **Site URL** under Auth URL Configuration. Allow the two exact redirects `https://YOUR-HOST/auth/callback` and `https://YOUR-HOST/auth/callback?next=reset-password`. Keep the standard PKCE-compatible email link templates. If you choose to verify a real owner's email recovery, the default Supabase mail service is restricted to project team addresses and rate-limited. Use a verified team address or configure an eligible SMTP provider. The public fictional accounts require no email delivery. [Supabase Auth email delivery](https://supabase.com/docs/guides/auth/auth-smtp)

## 3. Deploy the app on Vercel

1. Sign in as the owner of the intended Vercel project, connect GitHub, and import the repository. Select the Next.js preset, repository root, `main` as the production branch, Node 24.x, and the standard npm build. Choose the project name and identify its final production domain in **Domains**. Use that canonical domain for Auth redirects, the origin setting and evaluator links.
2. In **Settings → Environment Variables**, add the variables below to **Production**. Build-time `NEXT_PUBLIC_*` changes require a redeploy. Mark the service key sensitive in Vercel. Keep operator credentials server-side. For ordinary local verification, put the Postgres URL in the ignored evaluator env file. Vercel Marketplace injects a database URL that only the operator build override uses.

| Variable | Vercel Production |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Dedicated evaluation API origin |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public key from the same project |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only secret from the same project |
| `APP_ORIGIN` | Canonical production HTTPS origin, without a path |
| `NEXT_PUBLIC_ENABLE_DEMO` | `true` |
| `NEXT_PUBLIC_EVALUATOR_ONLY` | `true` |
| `SUPPORT_EMAIL` | Optional monitored address for this evaluation |

3. Leave Vercel system environment variables enabled so the production build recognizes `VERCEL_ENV=production`. Once `.env.evaluator.local` contains the canonical origin, run the local preflight. It validates origin syntax, key types and mode flags without printing values.

```sh
node --env-file=.env.evaluator.local scripts/check-deploy-env.mjs --hosted
```

4. Deploy. If the first import built using incomplete settings or selected a different domain, update both the Vercel variables and Supabase redirects, then redeploy. Check the build logs and confirm the canonical domain is accessible to an evaluator in a signed-out browser. Check Deployment Protection settings if Vercel asks for its own login.
5. Validate the two scopes before using a free plan. The app has no billing dependency. Vercel Hobby is for personal, non-commercial use and has Git ownership constraints. Confirm the assignment qualifies. The portrait upload limit is 4 MiB and the private downloads are resized, which fit within the standard Vercel Functions payload limit. [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Node 24 runtime](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) · [Function limits](https://vercel.com/docs/functions/limitations)

## 4. Run the hosted checks and prepare the handoff

1. Put `E2E_BASE_URL=https://YOUR-HOST` in `.env.evaluator.local`. Install Chromium once with `npx playwright install chromium` and run `npm run test:hosted` from this checkout. It checks the public origin specified in this file and does not start a local server. Use the dedicated evaluator project before anyone else starts testing. The smoke suite exercises the shared journey and leaves a fictional report.
2. Follow the desktop/mobile checklist and record the full app URL, repository URL, date and verified test results in the submission file. Check the reviewer can open the GitHub README and public app without making an account with the hosting provider. [Hosted checklist](HOSTED_CHECKLIST.md)
3. When the test sessions close, restore just the Aanya–Kabir walkthrough with the operator command below. Sign in as Aanya afterward and confirm Kabir's pending interest. Keep the first journey choice untouched for the evaluator.

```sh
node --env-file=.env.evaluator.local --import tsx scripts/seed-demo.ts --reset-journey
```

The scoped reset restores the pair's discovery settings and current cards, clears only their mutual interaction, and preserves the two sign-ins, portraits, other conversations and moderation records. It uses an operator Postgres connection. For a full restore of fictional fixtures on this dedicated project, the explicit maintenance option is `--reset`. [Evaluator guide](DEMO_GUIDE.md)

4. Add the two verified URLs to the form by **7 December 2026**. Point evaluators to `/demo` and share only the fictional demo credentials. [Submission record](SUBMISSION_READY.md) · [Form answer draft](SUBMISSION_ANSWERS.md) · [Official eLitmus form](https://docs.google.com/forms/d/e/1FAIpQLSffyFkIs6dI2WhXGbV3MVjc77iPckL4KctcBwU6hKdPJuysXQ/viewform?usp=publish-editor)
