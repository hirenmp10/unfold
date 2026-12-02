# UNFOLD private beta

The `unfold-v2-beta` branch contains the beta. The evaluator remains on `main` with its separate Supabase project and production alias. The annotated tags `elitmus-evaluator-verified` and `elitmus-evaluator-production` preserve the prior verified release and the deployed redesign.

## Operator workflow

1. Use a **fresh, independently budgeted Supabase project**, with signup and anonymous sign-ins disabled. Configure the email/password provider, the exact beta Site URL, and the beta origin's `/auth/callback` and `/auth/callback?next=reset-password` allowlist entries. Keep the evaluator project out of the Vercel beta environment.
2. Apply the branch migrations in order. For a disposable local environment, start the Supabase stack from this checkout and copy its local settings into the ignored `.env.local`. Use Node 24 and run `npm ci`.
3. Set `NEXT_PUBLIC_UNFOLD_BETA=true`, `NEXT_PUBLIC_ENABLE_DEMO=false`, the proper Supabase API URL, publishable key, and server-only secret key. Set `APP_ORIGIN` to the beta origin and `SUPABASE_BETA_PROJECT_REF` to the independent hosted project reference. For the operator command only, configure `SUPABASE_DB_URL` for the same project with certificate and hostname validation using `sslmode=verify-full`. Keep the DB URL out of the application runtime.
4. With the new project's empty Auth store, run `node --env-file=.env.local --import tsx scripts/bootstrap-beta.ts YOUR_ADMIN_EMAIL ABSOLUTE_PRIVATE_FILE_PATH`. The command activates the database gate and writes one bootstrap code to a new owner-only file. It rejects an already populated database. If you lose the bootstrap code, an operator with database access must reissue the administrator invitation privately.
5. Redeem that code with the administrator email through `/register`. Open `/admin`, create an invitation for an adult who agrees to participate, and deliver the code only to the specific email address named on the invitation. Share the beta's `/register` URL separately. A code is an email-possession credential and expires after 48 hours or its first successful use. The operator must actually deliver it to that mailbox for redemption to demonstrate possession. Never publish the code or collect a friend's password. Instruct users to decline if the invitation reaches an unexpected address.
6. Members select their own password, declare adulthood and accept the policies. They can opt into discovery during onboarding or later in Settings. They remove their accounts through Settings using the existing confirmation control. Beta admins can revoke invitations, review reports, suspend or restore members, and grant or revoke complimentary Plus. Restored members can re-enable discovery themselves.
7. For automated recovery email, configure authorized SMTP in Supabase and verify delivery and the callback with an authorized test address. Set `BETA_SMTP_CONFIGURED=true` only after that verification. Manual invitation delivery supports joining without SMTP. When recovery mail is unavailable, members see an explicit support notice. Offer feedback via the private invitation channel or a configured `SUPPORT_EMAIL`.

## Optional live generation

Studio provides Muse (profile wording), Connect (derived compatibility explanations), Spark (conversation themes), and Moments (general public activity ideas). Drafts are editable and require a person to review and use them. The output displays its source. The existing deterministic score and match rules control discovery.

To enable Gemini, use a Gemini API project with billing disabled and the verified Free tier. Set `BETA_AI_PROVIDER=gemini`, `BETA_AI_NO_BILLING=true`, `GEMINI_MODEL=gemini-3.1-flash-lite`, and store `GEMINI_API_KEY` as a server-only secret. The adapter also accepts `gemini-2.5-flash-lite` while available on the Free tier. Confirm model availability in the target account before activation. Keep consent unchecked by default. Provider requests carry selected catalog values or derived compatibility factors only. The database reserves up to four requests per account per UTC day and 30 across the project. Timeouts, invalid responses and exhausted quotas fall back to labelled rules. Free-tier inputs and outputs may be used by Google to improve its products. [Model and tier pricing](https://ai.google.dev/gemini-api/docs/pricing) · [Gemini API terms](https://ai.google.dev/gemini-api/terms)

## Mobile and safety

Open the beta website in **Chrome on Android** and use **Install app** or **Add to Home screen** in Chrome’s menu. In **Safari on iPhone**, choose **Share → Add to Home Screen**. On **desktop**, use the browser’s install icon or the beta’s install button when offered. Keep Play Protect enabled. The app is distributed as a PWA.

The worker caches the public offline page and its icon. Authenticated navigation goes to the network. The service worker cache holds no chat, API result, or photo. The 2.1 audit candidate opens installed sessions at the authenticated home. Physical Android and iPhone verification remains open. [Audit evidence](AUDIT_2_1.md)

The private gallery supports up to four still images. It is visible only to its owner. The designated primary portrait still uses the original two-party consent and version check. Profile bio is a private draft. A member may choose what to publish in the existing profile prompt. Typing status expires within seven seconds and uses participant-filtered Realtime database events. Read indicators use the existing message-history position. Browser push and device-level delivery receipts are outside this beta. The current matching form still uses the established gender and mutual preference choices.

Before inviting people, review applicability and phased requirements of India's data-protection rules, identify the operator and grievance contact, and establish retention and incident handling. Age eligibility is self-declared. The safety page provides practical meeting guidance. The app does not certify anyone's identity, and general activity ideas do not provide venue verification. [Privacy review](PRIVACY_AND_LEGAL.md)

## Test scope

The branch's Private beta checks start a fresh Supabase database and use independent synthetic accounts. The ordinary Quality checks keep the existing evaluator suite separate from beta admission tests. The repository's form submission remains a separate assignment artifact.

## Provisioned environments

The isolated [Mumbai Supabase project](https://supabase.com/dashboard/project/smegzyukvvngrnnzqeai) has nine applied migrations, an active database invitation gate, RLS on all 19 public app tables, and a private bucket. Its [separate Vercel project](https://vercel.com/hirenmp10-2887/unfold-v2-beta) has the beta origin and public variables configured for Node 24. The owner configured the server-only key in Vercel and saved the beta Auth settings. Hosted verification uses its canonical production domain.

The provider-recorded migration timestamps differ from the repository prefixes. The cloud project was initialized with the repository SQL through the connector. Inspect the ledger before using a second migration mechanism. No fixture seeding or evaluator reset runs against this database.

[Studio capture from the disposable beta test](screenshots/beta-studio-mobile.webp)

## Hosted release verification

The public beta origin is [unfold-v2-beta.vercel.app](https://unfold-v2-beta.vercel.app). Production uses the isolated beta API, Sensitive server credentials and a Node 24 build. Supabase signup and anonymous access are disabled, with email/password enabled and both beta callback destinations verified.

The hosted release check used disposable accounts and safe catalog options. Gemini 3.1 Flash-Lite returned three Muse, two Connect, three Spark and three Moments suggestions. Four provider calls were reserved for the test member. The fifth opt-in request used rules, as did requests without consent and requests after entitlement removal. Google account-level billing is controlled by the owner of the configured Free-tier key.

Hosted tests exercised administrator bootstrap, invitations and revocation, adult registration, profiles, owner-only gallery access, mutual matching, independent scenario answers, photo sharing and withdrawal, Realtime typing and message delivery, retry deduplication, notifications, moderation, suspension and blocking. After verification, the disposable accounts, test invitations and photos were removed. The public browser checks cover 360, 390, 768 and 1440 pixels, desktop Chromium installation, and an offline shell whose cache contains only public assets. Physical iOS and Android installation remain unverified. Test credentials and invitation codes stay outside the source tree.

## 2.1 feature candidate integrations

The live stability release still uses private invitations. These options apply only to a separately approved feature deployment. Use the [feature verification record](UNFOLD_2_1_FEATURE_CANDIDATE.md) to confirm which provider checks have completed.

- **Web Push.** Generate a VAPID key pair and set `PUSH_VAPID_SUBJECT` to a monitored mail address using `mailto:`. Set `PUSH_VAPID_PUBLIC_KEY` and store `PUSH_VAPID_PRIVATE_KEY` as a server secret. Test opt-in and revocation with a synthetic account. Verify actual delivery and app icon badges independently on each platform. The in-app centre remains available with Push disabled.
- **Registration.** Keep `BETA_REGISTRATION_MODE=invite_only` by default. For an approved private waitlist use `waitlist` and the allowed hostname for the Cloudflare Turnstile site and secret keys. Public email registration additionally requires `BETA_PUBLIC_REGISTRATION_APPROVED=true`, working Supabase verification email, recovery email and provider redirects, and explicit enablement of the private database launch policy. Google sign-in uses the existing Supabase OAuth callback for previously admitted accounts. Enable `BETA_GOOGLE_ENABLED` after verifying the authorized provider connection. Auth verification and recovery templates live in `supabase/templates`.
- **Invitation email.** When a verified sender is available, use `BETA_INVITE_MAIL_ENABLED`, `BETA_SMTP_HOST`, `BETA_SMTP_PORT`, `BETA_SMTP_USER`, `BETA_SMTP_PASSWORD` and `BETA_SMTP_FROM` to deliver invitations by authenticated TLS. Disable mail link tracking for invitations. Failed sends leave the email-bound invitation available for private manual delivery. Supabase verification and recovery use the provider's Auth SMTP configuration separately.
- **Administrator MFA.** Each organizer can enroll a TOTP authenticator from Admin. The new Trust and Safety and feedback queues require the verified second factor every session. Once all existing organizers have enrolled, a verified organizer can apply the same requirement to legacy administration from the Centre.
- **Installation.** Android Chrome users can use its Install app command. On iPhone, use Safari’s Share menu, then Add to Home Screen and Open as Web App when offered. On desktop use the browser install icon when available. Keep using the verified HTTPS origin. The product distributes no APK. Chromium simulation is separate from the physical Android and iPhone test matrix.
