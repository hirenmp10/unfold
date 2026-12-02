# UNFOLD 2.1 remaining feature backlog

The stability release verified on 3 December 2026 IST is commit `770d173a87f03566a63a44a49c2b306e67085ce8`. This list combines [tester feedback](BETA_FEEDBACK.md) with the UNFOLD 2.1 master specification. It tracks remaining product work and verification. The stability release leaves registration invite-only, the evaluator separate, and the existing visual design in place. Additional expenditure is capped at ₹0.

## P0 — Reliability and release gates

| Work item | Current state | Acceptance evidence |
| --- | --- | --- |
| REL-01 · Browser and device matrix (B01–B03, B08–B10, B13, B21) | Desktop Chromium passed session restart, PWA installation, offline recovery and cross-session sync. Firefox, WebKit and physical-device behavior remain open. | Run the release flows on desktop Chromium and Firefox, WebKit or Safari, Android Chrome, and iPhone Safari. Cover remembered and session-only sign-in, restart, keyboard use, offline recovery, consent withdrawal, badge support and an unsupported-browser fallback. Install the PWA from its verified HTTPS origin and leave Play Protect enabled. A future signed native release requires separate scope and authorization. |
| REL-02 · Investigate latency and rendering feedback (B05, B08–B10) | Warmed hosted samples and the synthetic slow-network audit establish baselines. A load-dependent production cause remains unconfirmed. | Reproduce the reported network conditions on consented devices, collect sanitized timing and failure classes, compare matched windows, and run bounded concurrency in an isolated environment. Prioritize evidence of slow dependencies, stale state or regression before changing infrastructure. |
| REL-03 · Repeatable controlled release evidence | The exact source artifact is deployed. Vercel's GitHub deployment route returned HTTP 429 during this release. | Verify the Git-backed route in an isolated deployment when the rate limit clears. Keep exact source and rollback identifiers, redacted checks, and real-data preservation baselines with each release. |

## P1 — Discovery and meaningful connections

| Work item | Current state | Acceptance evidence |
| --- | --- | --- |
| DISC-01 · For You, Explore, Search, New Members and Reconsider (B07, B16–B19) | The existing three-card daily view now fills empty slots automatically. The new API modes, cursor pagination, throttled search and Undo Pass exist. The consumer controls and mode routing remain open. | Connect the API modes to the approved Discover UI. Test lower-compatibility eligible profiles, search and filters, recent profiles, pass recovery, pagination and duplicate prevention. Protect hard eligibility, visibility, blocking and moderation in every mode. Preserve daily curation and keep private bios, photos, email and exact location out of results. |
| DISC-02 · Hybrid ranking and explanations (B16, B18) | The versioned API has catalog affinity, recent-signal ranking and a consent-gated provider rerank. The live daily view still uses its established compatibility score. Live 2.1 provider reranking remains unverified. | Compare rankings against a synthetic baseline and show why the order changes. Add user-controlled soft preferences and a feedback loop. Verify provider consent, quota, and a deterministic fallback. Send only authorized catalog selections or derived factors within the free budget. Keep eligibility independent of the provider. |
| JOUR-01 · Scenario activities and follow-ups (B15, B31) | Tuned scenario assignment, independent answers and mutual photo consent shipped. Existing journeys retained their original assignments. | Add optional activities, reflection, conversation cards, context-sensitive follow-ups, and consented AI suggestions. Cover distinct journeys and verify independent answers, skip paths, and safe behavior after withdrawal. |

## P2 — Notifications, PWA and profiles

| Work item | Current state | Acceptance evidence |
| --- | --- | --- |
| NOT-01 · Web Push and notification preferences (B03–B04, B06–B07) | In-app notification ordering, unread counts, and Realtime delivery are verified. The supported badging API is wired. Real background Push, preference controls, quiet hours and device badge behavior remain open. | Verify opt-in, revocation, session changes, time-zone-aware quiet hours, and message, match, interest and scenario delivery. Keep private content off lock screens. Test foreground, background, offline and unsupported devices independently, with in-app history and badge handling as fallbacks. |
| PROF-01 · Portrait and gallery controls (B10, B23–B25, B28) | Image retry, persisted uploads, private gallery access and version-bound consent are verified. Dedicated visual edit controls remain open. | Add Change photo, crop, zoom, rotate, preview, progress and retry controls after design approval. Test file validation, safe metadata removal, cancellation, failed upload recovery, explicit removal, and consent reset for every replacement. |
| PROF-02 · Bio editing states (B26–B28) | Private persistence and protection against overwriting newer edits are verified. Add, Edit, Remove and Cancel controls and unsaved-state feedback remain open. | Verify saved and dirty states, navigation and cancellation, explicit removal and retry. Separate private drafts from public profile text in the approved UI. |

## P3 — Consumer UI and product fit

| Work item | Current state | Acceptance evidence |
| --- | --- | --- |
| UI-01 · Navigation, settings, spacing and motion (B11–B14, B30–B31) | The frozen layout, light and dark themes, and public header remain in place. A navigation refresh, motion changes and a monochrome theme are open. | Obtain visual approval before implementation. Validate responsive layout, keyboard and screen-reader use, contrast, reduced motion, loading and empty states, and press or gesture alternatives. Compare new screenshots to the verified baseline. |
| UI-02 · Consumer copy and premium workflow (B29, B31) | Some consumer help text still mentions the evaluator. No paid feature was enabled. | Review and update approved consumer copy, clarify private sharing, improve Studio and Plus workflow where supported, and preserve the separate evaluator content. Verify user comprehension with consented testers. |

## P4 — Trust, privacy and registration operations

| Work item | Current state | Acceptance evidence |
| --- | --- | --- |
| TRUST-01 · Moderation operations | Basic reports, bans through existing safeguards, scoped administrative review and restrictions are present in the existing beta. Full Trust and Safety Centre workflows remain open. | Add structured queues, review ownership, evidence access boundaries, appeal and restoration, dated audit records, and stronger administrator authentication where available. Verify roles and abuse cases without using private conversations from real members as fixtures. |
| TRUST-02 · Privacy, policy and feedback operations | The invitation gate, private media, and explicit sharing consent remain in force. Operational readiness for broader launch remains open. | Confirm the operator, privacy obligations, community rules, support and grievance contacts, handling and retention of reports, incident response, and data rights. Add opt-in feedback intake and internal triage. Exclude personal tester data from telemetry and documentation. |
| REG-01 · Verified registration, recovery and safer invitations | The invite-only flow is live. Automated recovery is disabled in production. Waitlist, public registration, Google sign-in, SMTP delivery and public CAPTCHA remain open. | Verify real mailbox ownership and email delivery, recovery, provider redirects, server-validated CAPTCHA and abuse rate limits. Keep expiring, revocable, single-use invitations. Require moderation readiness, privacy review, a free hosting and service check, and explicit owner approval before enabling a public mode. |

## P5 — Second-round beta verification

Run the approved device matrix and regression suites on the next candidate before expanding access. Collect voluntary feedback using anonymized reproduction steps and link each item back to the audit. Keep the statuses explicit. A backend endpoint, working fallback or pass on one browser leaves the remaining UI, provider or device acceptance work open. [Original tester evidence](BETA_FEEDBACK.md) · [Privacy and legal notes](PRIVACY_AND_LEGAL.md)
