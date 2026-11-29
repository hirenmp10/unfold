# Evaluator guide

Open `/demo`. Use a private window or a separate browser profile for the second member. The Supabase project must already have the migrations and seed.

| Account | Email | Password |
| --- | --- | --- |
| Aanya | `aanya.unfold@example.com` | `UnfoldDemo2026!` |
| Kabir | `kabir.unfold@example.com` | `UnfoldDemo2026!` |
| Meera, moderator | `moderator.unfold@example.com` | `UnfoldDemo2026!` |

1. Sign in as Aanya, open Discover and expand **Why you might connect**.
2. Express interest in Kabir from Discover if he appears, or respond to his incoming signal from Connections. His pre-seeded interest creates a match.
3. Sign in as Kabir separately and open the same journey from Connections. Aanya and Kabir each answer the icebreaker, then choose one option in the shared scenario. Refresh the journey or allow a few seconds between separate submissions.
4. Choose **Agree to reveal** in only one browser. Review the private preview first. Both photos stay private after a single choice. Choose it in the second browser to reveal both. Try withdrawing permission. Chat remains available.
5. Send a message. Try reporting that message or ending and blocking the connection. Blocking is durable.
6. Check Plus to try a payment-free selection and Meera’s moderation queue to see two seeded reports. Review is limited to the demo cohort.

Other starting states include a seeded chat with Dev, a scenario with Riya and an icebreaker with Veda. The starter records and illustrations are fictional. Use fictional information in messages and reports. Shared member credentials and portraits are protected from modification. Other evaluators can still advance or close journeys. If the walkthrough is already used, close both browser sessions and run `npm run seed:demo -- --reset-journey` locally or the evaluator-file command in the deployment guide. This restores eligible discovery for the two personas and clears their pair history, including messages and consents. Their identities, portrait files, unrelated conversations and moderation records remain available. Use the full `--reset` only to re-create the tagged fixture identities. Use the regular registration form on a local instance to test non-demo account deletion.
