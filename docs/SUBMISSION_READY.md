# UNFOLD submission record

**eLitmus Software Developer assignment · 7 December 2026 deadline**

| Item | Status |
| --- | --- |
| Product | UNFOLD |
| Tagline | Discover the person, not just the profile. |
| Live application URL | [Vercel production](https://unfold-azure-one.vercel.app/demo), public evaluator entry verified |
| GitHub repository URL | [hirenmp10/unfold](https://github.com/hirenmp10/unfold) |
| Supabase evaluator environment | Eight migrations verified, RLS on 18 public tables, 22 private portraits, 23 fictional accounts and messages in the Realtime publication. Provider signup and anonymous sign-ins disabled. Email sign-in, production Site URL and both callback destinations verified. |
| Hosted smoke checks | Five Chromium tests passed, including the two-user journey, private media, Realtime, moderation, and a four-width responsive review. [Hosted run](https://github.com/hirenmp10/unfold/actions/runs/46862649848) |
| Submission readiness | Hosted evaluator walkthrough and provider Auth settings verified. Review the form before submitting. |

## Problem and differentiator

Early-career professionals in Bengaluru may prefer a few understandable introductions to continuous browsing. UNFOLD combines explainable recommendations with an optional guided first conversation. Each person answers privately. Sharing a portrait requires separate consent to the current version and can be withdrawn. This product premise is a hypothesis for an opt-in pilot.

## Demo credentials

All three fictional accounts are available in the hosted evaluator environment.

| Role | Email | Demo password |
| --- | --- | --- |
| Member A, Aanya | `aanya.unfold@example.com` | `UnfoldDemo2026!` |
| Member B, Kabir | `kabir.unfold@example.com` | `UnfoldDemo2026!` |
| Demo moderator, Meera | `moderator.unfold@example.com` | `UnfoldDemo2026!` |

1. Open `/demo` and sign in as Aanya. In Discover, expand Kabir’s compatibility explanation and select **Interested**. His seeded interest turns it into a match. Incoming interest in Connections also leads to the journey.
2. Sign in as Kabir in a separate browser context and open Aanya’s connection. Answer the icebreaker in both sessions. Submit one scenario answer and check that the other person still cannot see it. Submit the second answer.
3. Preview each member’s portrait. Consent as only one person and check that the partner’s portrait stays hidden. Consent in the second browser and verify both portraits. Withdraw consent and confirm shared access closes.
4. Exchange a fictional message, try reporting it and check the result in Meera’s moderation queue. Block the pair last. A candidate with operator access can restore this walkthrough for the next review. [Evaluator guide](DEMO_GUIDE.md)

## Implementation and stack

- Next.js App Router, React, strict TypeScript, Tailwind CSS, Zod, Lucide, Motion, Radix Slot and Sharp run on Node.js. Supabase provides PostgreSQL, Auth, private Storage and Realtime. GitHub Actions defines release checks and Vercel is the target production host.
- Adult signup and profile onboarding exist in the standard build. In evaluator-only mode, the public entry point opens the demo and the registration API rejects new registrations.
- The product implements mutual matching, scenario gating, private versioned portraits, contact blocking, reports, scoped moderator actions, message retry deduplication, discovery pause, export and account deletion. The Plus selection is a billing-free simulation.
- The seeded roster includes 22 fictional profiles, a pending match, different connection stages and example reports. The maintainer can rewind the Aanya–Kabir pair without replacing the identities or portraits. [Architecture](ARCHITECTURE.md)

## Matching, acquisition and revenue

Eligible candidates share the cohort and city and satisfy both members’ discovery and eligibility filters. Ranking uses values (25%), relationship intention (20%), lifestyle (20%), communication (15%), interests (10%) and availability (10%). The database snapshots up to three results per Asia/Kolkata day and shows reasons grounded in shared preferences. The score represents preference alignment.

Start with consenting Bengaluru members through coworking spaces, interest communities and alumni partners. Measure recommendation coverage by preference group, activation, and mutually engaged pairs. Expand geography after the first cohort sustains coverage and safety operations. Any use of recruitment outreach requires separate permissions and a lawful opt-in design.

Keep matching, chat and safety free. Explore optional advanced preferences and richer explanations at ₹199 per month or ₹499 per quarter. At 10,000 monthly active users and a hypothetical 3% paid rate, ₹199 per month would yield ₹59,700 in modeled gross monthly revenue before costs and taxes. Customer demand and paid conversion are unvalidated. [Matching algorithm](MATCHING_ALGORITHM.md) · [User acquisition](USER_ACQUISITION.md) · [Business model](BUSINESS_MODEL.md)

## Privacy and legal

Only opted-in members belong in a real-user project. The dedicated evaluator project uses fictional identities, application cohort checks and a closed signup configuration. Real user data and eLitmus recruitment records stay outside the evaluator environment. The app checks adult declarations, limits exposed fields, stores photos privately, allows consent withdrawal, and supports report, block, export and deletion. Access controls operate in the database and the app.

The age declaration is self-reported. Before real-user operation, review the phased Indian DPDP obligations, operator identity, platform responsibilities, support and grievance channels, moderation, retention and consent with the appropriate advisers. [Privacy and legal review](PRIVACY_AND_LEGAL.md) · [Threat model](SECURITY_AND_THREAT_MODEL.md)

## Verification

The local rechecks used PostgreSQL, Supabase Auth, PostgREST, Storage, Realtime and Mailpit. The database catalog check confirmed the RLS settings on all 18 app tables, auth triggers, scoped grants, the private bucket, Realtime publication, two demo members and the moderator. The checkout passed lint, strict TypeScript and the optimized build, with 12 Vitest tests, 62 PostgreSQL assertions and four concurrency checks. The standard Chromium suite passed five tests, and the evaluator-only production build passed its four selected tests. Those browser tests cover the two-person journey, consent gates, WebSocket delivery, retry deduplication, reporting, blocking, protected navigation and the shared demo entry.

The scoped reset was exercised after a completed browser run. It retained account and portrait identifiers, unrelated messages and report records. Gitleaks scanned the Git history without reporting a leak. GitHub publication succeeded on 1 December 2026. The remote commit and source tree were verified. The final hosted suite passed on 2 December 2026 after the provider Auth changes. An earlier rerun found the shared pair already matched. The passing run began with a scoped rewind and verified the report from that run in Meera’s queue. It also checked evaluator-specific Support navigation. Earlier GitHub quality runs encountered a PostgreSQL backend crash during two direct permission probes. The tests now check the effective grants and retain the authorized calls and separate journey checks. [Hosted checklist](HOSTED_CHECKLIST.md) · [Baseline audit](AUDIT_REPORT.md)

## Limitations and future improvements

The shared public personas can still be used by multiple reviewers, so restore the test pair between separate evaluations. A rewind intentionally replaces its progress and messages. The app uses one-city discovery and self-declared age. Real-user launch work includes independent safety review, abuse handling, data retention, marketplace density validation, onboarding research, and pricing tests. [Product quality review and candidate decisions](PRODUCT_REVIEW.md) · [Known limitations](KNOWN_LIMITATIONS.md)

## Disclosures and next action

AI assisted the implementation, tests, copy, artwork and documentation. The underlying framework, tooling and font packages are listed with attribution. Review the product decisions and verification results before submitting. [Third-party disclosures](THIRD_PARTY_DISCLOSURES.md) · [Decision log](DECISION_LOG.md)

Review the candidate details and paste the verified links into the eLitmus form. [Exact deployment steps](DEPLOYMENT.md) · [Submission answer draft](SUBMISSION_ANSWERS.md)
