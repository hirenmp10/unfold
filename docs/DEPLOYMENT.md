# Deployment

The target is a Vercel evaluation application with a dedicated Supabase project and an authorized GitHub source repository. The account operator owns the projects, keys and destination visibility. Use free options available for the intended evaluator use and check current provider limits before enabling additional services.

## GitHub

1. Create an empty GitHub repository using your chosen account, name and visibility. Include the evaluation team if access is restricted.
2. From the UNFOLD directory review `git status --short` and `git diff --check`. Commit the project source if needed. Leave `.env.local`, dependencies, test artifacts and uploads out of the repository.
3. Add the new repository origin and push the reviewed branch.

```sh
git remote add origin https://github.com/YOUR-ACCOUNT/unfold.git
git push -u origin main
```

## Supabase

1. Create a dedicated evaluation project. Keep any production user population in a different project and use a different service key.
2. In Auth, enable email/password, disable anonymous signup and set a minimum of 10 characters. Use the standard Supabase PKCE-compatible email links. For real-user projects, review the provider’s secure password change settings and access-token lifetime. Seeded test accounts are email-confirmed by the admin API. Set the hosted Vercel URL as Site URL after creation and allow the exact `https://YOUR-HOST/auth/callback` and `https://YOUR-HOST/auth/callback?next=reset-password` redirect URLs. Add localhost only on projects intended for development from that machine.
3. Configure reliable mail delivery for confirmation and password resets. Verify provider limits and allowed recipients. For a private local evaluation, the CLI mail catcher can be used instead.
4. Link and apply migrations. The migrations create the private image bucket, RLS and Realtime publication entry.

```sh
npx supabase login
npx supabase link --project-ref YOUR-PROJECT-REF
npx supabase db push
```

5. Use a temporary local `.env.local` with the evaluation API URL, publishable/anon key, service-role key, and database URL from the project’s direct connection or session pooler. Set `ALLOW_DEMO_SEED=true` for the remote seed and run `npm run seed:demo`. Provision fixtures after applying all migrations and before enabling evaluator access. The demo flag controls app entry points. Use a separate project without shared identities for any real-user deployment. Keep the DB URL and seed override in local operator configuration only. Remove hosted secrets from the local file when no longer needed.
6. Keep Storage bucket `private-profile-media` private. Avoid broad Storage object policies and let the migrations manage application grants.

## Vercel

1. Import the reviewed GitHub repository as a Next.js project. Select a supported Node runtime satisfying `package.json` and use the default npm build.
2. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_ORIGIN`, `NEXT_PUBLIC_ENABLE_DEMO=true` and, if available, a monitored `SUPPORT_EMAIL`. Set `APP_ORIGIN` to the final canonical scheme and host. The service key is server-only. Development and preview should use separate credentials when possible.
3. Deploy and verify the canonical URL. Return to Supabase to finish Auth redirect configuration. If Vercel Deployment Protection is enabled, configure intended evaluator access explicitly.
4. Test desktop and mobile landing and verify both demo member logins in different sessions. Verify daily discovery, a fresh mutual match, both photo choices and withdrawal, live message delivery, a report and block, the scoped moderator, and password reset through a verified address. For reused projects reset the shared demo before handing off the link.
5. Use the official assignment form to enter the actual hosted URL, GitHub URL and tested credentials. The PDF gives the form destination. Confirm what was submitted and retain a record.

Check provider plan suitability and rate limits for real-user use. A candidate-only evaluation site has a different operating posture from a commercial dating service. [Vercel Hobby plan](https://vercel.com/docs/plans/hobby) · [Supabase local development](https://supabase.com/docs/guides/local-development) · [Supabase password Auth](https://supabase.com/docs/guides/auth/passwords)
