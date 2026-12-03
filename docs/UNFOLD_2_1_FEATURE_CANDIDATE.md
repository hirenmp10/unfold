# UNFOLD 2.1 feature candidate

The separate [controlled release verification](UNFOLD_2_1_RELEASE_VERIFICATION.md) records follow-up WebKit, migration, provider and device checks.

The candidate is on `unfold-v2.1-features`. Production continues to serve stability commit `770d173a87f03566a63a44a49c2b306e67085ce8`. The annotated rollback reference is `unfold-2.1-stability`. Candidate pushes are excluded from Vercel Git deployment. This work applied migrations and test writes to a disposable local Supabase stack. The public beta received read-only HTTP checks. The separate evaluator deployment was also checked with a public GET. [Public beta](https://unfold-v2-beta.vercel.app) · [Evaluator](https://unfold-azure-one.vercel.app/demo)

## Product and verification

| Feature | Delivered and exercised | Remaining acceptance |
| --- | --- | --- |
| Discover | Consumer For You, Explore, Search, intention filters, New Members, Reconsider, Undo Pass and refresh. Home uses the same three daily ranked picks. In SQL, interest affinity lifted the Films profile above a tied Fitness profile for a reader. Explore still showed both. Browser checked eligibility backfill, filtered search and undo. SQL checked blocking and throttling. | A live Gemini rerank and opt-in suggestion need a candidate deployment with an authorized provider key. Ranking uses catalog concept overlap, weighted compatibility and recent decisions, with deterministic tie-breaking. The compatibility score describes shared factors. |
| Journey and chat | Eight optional activity cards include private choices, a paired guess game and follow-up prompts. Match motion and optional draft conversation starters are beta-only. Browser and SQL verified independent answers and photo permissions. | The follow-up provider is optional. Product impact requires another tester round. |
| Notifications | In-app activity and live unread counts. Optional opt-in Web Push uses VAPID, category and quiet-hour controls, generic previews, capped devices, and expiry or invalid-endpoint cleanup. SQL verified queue and preference enforcement. Unit tests verified encryption and generic worker messages. | Live push delivery, background badge behavior and provider credentials remain unverified. Delivery retries run on the next qualifying app write. The current push categories are message, interest, match and scenario. |
| Installation | Platform guides, maskable icon, authenticated start URL, service worker with an explicit update action, and public offline shell. Persistent Chromium installed the app via DevTools Protocol and resumed authenticated Home after restart. Reconnect and service-worker cache checks passed locally. | Android Chrome and iPhone Safari need physical-device testing. No APK is published. |
| Profile | Private portrait and gallery editing includes crop, zoom, rotation, preview, compression, upload progress, retry and removal. Private bio has explicit Add, Edit, Save, Cancel and Remove states. Chromium exercised upload interruption and retry, reload, owner-only media, and blocked access after portrait replacement. | Physical mobile photo workflows are pending. The editor accepts JPEG, PNG and WebP. |
| UI | More compact mobile navigation, settings shortcuts, monochrome theme, responsive grids, motion and transitions, fewer evaluator references in beta, and private photo and chat recovery. Verified 40 route and viewport combinations with zero horizontal overflow. | A second round of usability feedback and physical-device verification remain open. |
| Trust and Safety | Filtered report queues, assessment severity, assignment, scoped report evidence, reasoned warnings, discovery restrictions, suspension and restoration, protected decision history and appeals. The Centre and feedback queue require Supabase AAL2. Verified member denial, staff AAL1 denial to the new queue, real TOTP enrollment, a restriction and an approved appeal. | Legacy tools can be migrated to AAL2 after administrators enroll. Temporary expiry, separate permanent-ban policies, organization-level roles, automated image review and aggregate reporting are outside this candidate. |
| Registration | The existing invitation gate and recovery are preserved. Candidate includes invite-only, waitlist and public-email configuration, independently closed database launch policy, short-lived single-use email-bound tickets, CAPTCHA validation, rate limits, optional Google sign-in for admitted identities, branded Auth templates and separate TLS SMTP invitations. SQL verified the closed default, ticket consumption and blocking unconfirmed access. A real local Mailpit recovery email completed a synthetic password reset. | Live email and recovery, Google, CAPTCHA and waitlist delivery need authorized provider setup. Google is an optional sign-in path for existing admitted members. Public registration needs explicit approval and verified operational readiness. |
| Voluntary feedback | Member Settings intake with category, rating and text, daily limit, and an AAL2 staff queue. Browser and SQL verified submission, member denial and staff access without identity in the queue response. | Screenshot attachments and outbound follow-up are open. |
| Reliability and preservation | City-scoped Realtime hints carry no member ID or profile content. A final browser state flow measured under one second to show an eligible synthetic profile. The dry run matched 12 fingerprints from the pre-feature snapshot across accounts, profiles, preferences, matches, messages, portraits, gallery, private objects, invitations, administrators, journeys and bios. The new profile column used its default in the comparison. | Candidate production behavior and load at real beta concurrency remain unmeasured. |

The consumer candidate leaves public registration closed. Age is self-declared and checked against the submitted birth date. Real accounts, photos, private text and identifiers were kept out of the isolated tests and provider requests.

## Before and after

These are actual 390 × 844 Chromium captures from the same disposable account and dataset. The stability build used the audited source at `770d173`. Each screenshot used light theme and reduced motion.

| Page | Stability | Candidate |
| --- | --- | --- |
| Discover | [Before](screenshots/unfold-2-1-features/stability-discover.png) | [After](screenshots/unfold-2-1-features/candidate-discover.png) |
| Profile | [Before](screenshots/unfold-2-1-features/stability-profile.png) | [After](screenshots/unfold-2-1-features/candidate-profile.png) |
| Settings | [Before](screenshots/unfold-2-1-features/stability-settings.png) | [After](screenshots/unfold-2-1-features/candidate-settings.png) |

## Measured results

Five timed loads followed one warm-up per route. The table gives medians in milliseconds from this runner. Authenticated browser measurements were on loopback using local production builds and identical synthetic account data.

| Route | Stability TTFB / DOMContentLoaded | Candidate TTFB / DOMContentLoaded |
| --- | ---: | ---: |
| Home | 68 / 164 | 61 / 157 |
| Discover | 59 / 149 | 54 / 141 |
| Profile | 61 / 161 | 58 / 133 |

The Chromium walkthrough covered an aborted photo upload and read, short offline periods, reconnection, and recovery. Offline and upload tests used synthetic accounts.

On the live stability deployment, five read-only requests per route returned HTTP 200. Median TTFB / total was 211 / 214 ms for Login, 160 / 161 ms for Register, 85 / 85 ms for the manifest, and 106 / 106 ms for the worker. The earlier hosted new-member result was 17.5 seconds. Final local two-session observations ranged from 347 to 813 ms. Different environments prevent a production improvement estimate from those two numbers.

## Release boundaries

- The six new migrations use versions `20261203000300` to `20261203000800`. Rehearse against the exact target, compare data fingerprints, and apply the migrations before serving the new source. If an application rollback is needed, restore the stability alias and leave the additive schema in place pending review.
- Leave public provider signup and anonymous login disabled for the private beta. For later public activation, confirm real email verification, recovery, CAPTCHA, legal terms, support and grievance contacts, retention, incident response and human moderation. Require final owner approval before changing both launch gates.
- Verify a free SMTP provider and the sending domain before enabling email integrations. Verify the beta redirect URLs and Google OAuth consent/configuration in the provider dashboards. Keep SMTP, CAPTCHA and VAPID secrets in private environment settings. Enroll organizers before enabling stricter protection on legacy tools.
- Run the candidate's browser and database suite, then verify the candidate on the approved hosted domain with a synthetic pair. Record real device results independently. Additional expenditure for this candidate was ₹0.

[Feedback traceability](BETA_FEEDBACK.md) · [Operator and integration guidance](PRIVATE_BETA.md) · [Privacy and legal considerations](PRIVACY_AND_LEGAL.md)

## Final candidate checks

Application and test source at `d87666d0c8fb0d5780758a35dd388ef2c51c8fca` passed lint, TypeScript, 20 Vitest tests, the optimized build, SQL authorization and migration checks, and the concurrency suite. GitHub Actions passed six standard browser flows, five evaluator-only browser flows, and the complete synthetic private-beta walkthrough in Chromium and Firefox. The read-only production smoke passed. The commit range passed the secret scan and npm reported zero known advisories. [Quality checks](https://github.com/hirenmp10/unfold/actions/runs/47039356486) · [Private beta checks](https://github.com/hirenmp10/unfold/actions/runs/47039356437)

Playwright WebKit on Linux verified discovery, profile persistence, crop and offline upload retry, private gallery recovery, and the Studio fallback and request cap. The full run ended with WebKit's internal `NetworkLoad.cpp` error before the match and notification-preferences checkpoint. The candidate uses labeled 24-hour text entry for quiet hours to avoid browser-specific native time widgets. A separate SQL run verified quiet-hour suppression, delivery eligibility outside quiet hours and expired-device cleanup. Provider-backed Web Push did not register in the headless Chromium attempt. Physical Android and iPhone installation, push delivery, and icon badges remain unverified. [WebKit job](https://github.com/hirenmp10/unfold/actions/runs/47039356437/job/144023503977)

The candidate remains available for review on its GitHub branch. Full release readiness still requires a complete Safari or WebKit run and explicit approval for beta production. Provider-backed Gemini, remote mail delivery, OAuth, CAPTCHA and push require their own hosted checks. Public registration remains closed. Production writes and paid services were outside this verification.
