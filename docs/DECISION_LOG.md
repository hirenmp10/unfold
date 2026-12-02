# Decision log

Candidate review is pending for all choices below. They are AI-proposed implementation decisions or reversible defaults derived from the supplied brief.

| Decision | Rationale and alternatives | Trade-off and validation |
| --- | --- | --- |
| Three fixed daily slots in Asia/Kolkata | A stable introduction gives members space to decide. Considered dynamic backfilling and rolling windows. | Some users see fewer than three or an empty day. Measure coverage and test alternative caps with consent. |
| Ordered pair and workflow RPCs | Database transactions keep reciprocal interest, state and blocking consistent across requests and direct database clients. Considered server-only state and JSON in one profile. | Requires SQL review and integration tests. Verify simultaneous interests, denials and revocation. |
| Photo permission tied to current versions | Replacement should not inherit consent. Considered public blur and short-lived signed URLs. | A new upload requires new agreement. Exercise direct storage denial, replace and revoke paths. |
| Optional skip by both participants | Gives people a direct chat path without bypassing photo consent. Considered compulsory journey and one-person skip. | Some matches never complete scenarios. Observe voluntary choices and the effect on abandonment. |
| One city and explicit hard filters | Useful marketplace density is local and preferences should apply both ways. Considered nearby radius, travel detection and preference loosening. | No location inference or cross-city reach. Monitor cohort coverage, especially for underrepresented preferences. |
| Seven grouped onboarding screens | Group related fields and request the age declaration at signup to enforce access before onboarding. Considered a separate screen per field. | Uses sessionStorage for drafts on the same tab. Verify keyboard and mobile usability, and assess time to completion. |
| Restricted fictional evaluator cohort | Shared accounts can demonstrate both sides without touching real records. Considered a fake browser sandbox and seeding real users alongside test data. | Shared fixtures can be modified. Use a dedicated evaluator project and a scoped reset command. |
| Simulate subscription without billing | Demonstrate stated interest and clear pricing without handling payment details. Considered selling larger batches. | The exercise cannot validate paid conversion. Confirm user value and costs before a real pilot. |
| Deploy via requested stack | GitHub and Vercel configuration plus Supabase migrations are reproducible and easy to review. | Hosted delivery needs credentials and authorization. Verify in an isolated project when available. |
| Opt-in evaluator-only build | Public visitors can reach the seeded experience directly. Pair it with disabled provider signup in a dedicated project. | The public evaluation excludes real signup. Keep the standard build for local onboarding and privacy tests. |
| Operator-only rewind | Restore the primary two-person demonstration without allocating more users per visitor. Protect the database target and fixture identities. | Shared sessions still affect the same pair. Coordinate the reset and reconsider isolation if reviewers overlap. |

## Production evaluator sprint

| Problem | Decision and alternative | Trade-off and risk | Validation | Ownership |
| --- | --- | --- | --- | --- |
| Reviewers need to know which demo identity to use first | Lead with Aanya, describe each role in the account chooser, and keep the manual sign-in details available on demand | Shared demo accounts remain stateful. Concurrent reviewers can affect the same walkthrough | Hosted Chromium authenticated both members in separate contexts and entered the moderator view | AI-assisted implementation. Candidate review pending |
| Hosted fixtures needed privileged setup without copying keys out of Vercel | Run the existing seed and scoped reset as explicit one-off build overrides. A public reset endpoint would add a sensitive administrative surface | Operator access is required to restore the walkthrough. The fixture job uses the dedicated operator connection with verified TLS | Hosted read-only preflight, fixture counts and browser journey | AI-assisted implementation. Candidate review pending |
| Cloud Chromium did not trust its proxy certificate | Run hosted checks in GitHub Actions against the real origin with normal TLS validation | The suite changes shared fixtures and must be followed by a scoped restore | Four hosted browser tests and screenshot artifacts | AI-assisted implementation. Candidate review pending |

## Frontend redesign

The refreshed presentation uses the existing typefaces and fictional photography, an original petal motif, and CSS motion. Mobile keeps all account destinations visible in the bottom bar. At narrow widths the bar uses two rows to preserve readable labels and touch targets. The photo reveal animates newly authorized content in and removes it immediately on withdrawal. These are AI-assisted decisions for candidate review. The layout checks cover four widths and keyboard activation of the public feature showcase.
