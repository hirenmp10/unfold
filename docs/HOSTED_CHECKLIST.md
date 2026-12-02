# Hosted evaluator verification

**Production origin** [UNFOLD](https://unfold-azure-one.vercel.app)

The [submission record](SUBMISSION_READY.md) links to the latest run and records the restored demo state.

For repeatable coverage run `npm run test:hosted` with `E2E_BASE_URL` and the dedicated project's public configuration in `.env.evaluator.local`. Then verify the remaining navigation and provider settings manually. The guided check creates messages, submits a fictional report and blocks the pair. Run it before the reviewer starts and use the operator reset afterward. The pair reset preserves the five-reports-per-hour limit and existing reports. For repeated smoke runs, wait for the limit to clear or use a separate disposable test project.

| # | Check on the canonical URL | Evidence to record |
| --- | --- | --- |
| 1 | Open the landing page in a signed-out desktop browser. | HTTPS success, rendered first impression and public access. |
| 2 | Open /demo and sign in as Aanya and Kabir in independent browser contexts. | Both reach their own dashboard. Meera reaches the scoped report queue separately. |
| 3 | Open Aanya’s Discover page. | Up to three eligible cards, with Kabir present after a fresh reset. |
| 4 | Inspect a compatibility explanation. | Contributions match the displayed shared factors and make no relationship prediction. |
| 5 | Select **Interested** on Kabir. | Aanya and Kabir can see the same new connection. |
| 6 | Complete icebreakers and scenarios in both sessions. | Each response is accepted in the required order. |
| 7 | Pause after one scenario answer. | The other participant cannot see that answer yet. |
| 8 | Preview both portraits and agree in one session only. | The partner’s portrait stays hidden and its protected request is denied. |
| 9 | Agree separately in the second session. | Both reviewed portraits load from the app with `Cache-Control: private, no-store`. A stale version fails consent. |
| 10 | Withdraw in one session and refresh the other. | Both shared images are hidden on refresh. New media requests are denied. |
| 11 | Request the same URL with no login, and test a direct Storage request. | The app denies unauthorized image retrieval. Direct Storage denies access. |
| 12 | Send a fictional message. | The other context receives a Supabase Realtime message. The browser suite requires a WebSocket event. |
| 13 | Retry an interrupted response from a committed send. | Both sessions show a single stored message. |
| 14 | Report the fictional message. | Meera can see the report in the fictional cohort. |
| 15 | Block the pair and attempt another send. | The server denies further communication. |
| 16 | Visit moderation as a normal demo member. | The route and admin operation deny access. |
| 17 | Check mobile widths and desktop. | Account navigation, controls and content remain usable. |
| 18 | Open the public links for How it works, Safety, Pricing, Privacy and Support, then check Home, Discover, Connections, Messages, Profile, Settings and Plus. | All routes load and exposed actions work for their roles. Evaluator-only signup redirects to the demo and rejects registration. |

Verify the Supabase migration ledger with the evaluator preflight. Check the provider settings endpoint for disabled signup and anonymous sign-ins and enabled email sign-in. An intentionally expired recovery redirect can confirm the Site URL fallback, both permitted callback destinations and rejection of an unrelated origin without sending email. Verify deploy headers on the actual origin. If testing email recovery as the operator, use a separate disposable project or a permitted team address and remove any temporary account before the dedicated project is handed to reviewers. Check both submitted URLs in a signed-out session and record any access requirements in the form. [Deployment and reset commands](DEPLOYMENT.md)
