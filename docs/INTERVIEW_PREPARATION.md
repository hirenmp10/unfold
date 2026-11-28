# Interview preparation

Read the source paths and rehearse using two real browser sessions. Treat this document as a proposed explanation you can verify and challenge against the repository.

| Product question | Answer to defend |
| --- | --- |
| Why UNFOLD and why young professionals? | Busy schedules make endless browsing and stalled conversations plausible problems. The product tests an explained, limited set and a small joint activity. Validate the problems with consenting research participants. |
| Why Bengaluru first? | A city-local network needs density across mutual preferences before additional cities are useful. Bengaluru is the first test geography from the brief. |
| How does this differ from Tinder, Hinge or CMB? | Published services already use prompts and recommendations. The distinct sequence here combines deterministic reasons, independently answered activities and separate photo choices. |
| Why only three and why optional photos? | Three bounds choice and allows attention to each introduction. Photo permission protects people's timing preferences. Test whether too few recommendations or extra effort hurts useful engagement. |
| What if someone wants to skip? | Both can choose regular chat immediately. Photo sharing still requires the guided exchange and dual consent. Anyone may end or block. |
| How would you get the first 1,000? | Recruit concentrated city cohorts via coworking, alumni and interest groups. Measure coverage and activity before widening. Referral links never reveal whether a recipient joined. |
| Why would people pay? | Preferences and deeper insights may support better decisions. Test willingness to pay with transparent experiments. Basic participation and safety stay free. |
| What is success? | Count unique, weekly mutually engaged pairs. Check report rates, recommendation coverage and attrition after a successful match as separate signals. |
| What could fail? | Sparse marketplace, uneven coverage, weak interest in structured prompts, safety incidents, poor willingness to pay and dependency on human moderation. |

| Technical question | Answer and code to inspect |
| --- | --- |
| Why this stack? | App Router shares types and components between server and browser. TypeScript reduces boundary mistakes, Zod validates HTTP input, and Postgres gives transactional pair updates and constraints. Supabase provides Auth, Realtime and Storage. The monolith makes the deployment and permission model easier to follow. |
| How are profiles represented? | `20261128000100_schema.sql` separates private identity, preferences, media versions and reaction records. One canonical match is also the conversation. Two participant rows hold private progress. |
| How are scores calculated? | `20261128000200_matching.sql` filters first, applies a weighted deterministic score, persists three slots and rechecks eligibility when read. With bounded attributes the cost is linear over the candidate pool plus a bounded top-three sort. |
| How do you avoid duplicate connections and races? | Canonical UUID ordering, a transaction advisory lock, ordered profile row locks, and a pair unique constraint. Both participants can submit simultaneously and reach the same pair. |
| Why can't someone advance the journey in DevTools? | Each RPC uses Auth identity and pair membership. Transitions, scenario options, answer release and consent versions are checked in `20261128000300_journey.sql`. |
| How do photos work? | Uploads are normalized to WebP and stored privately. The database binds each yes to that user's current image. The API rechecks both consents before returning bytes with no-store. |
| How do sessions and messages work? | Supabase Auth manages sessions and verified user identity. The Next proxy refreshes cookies for protected pages. Message writes serialize with blocking. Realtime is filtered and rechecks RLS. The client refreshes persisted history on events and periodically. |
| How does RLS limit access? | Table permissions close raw reads and writes. Message SELECT has an explicit active-member policy. Other reads are narrow RPC responses. Role scope separates demo and real accounts. |
| At one million users, what becomes a bottleneck? | Candidate scoring per new daily set, WebSocket fan-out, indexes on message history and human review. Use observed plans and metrics to decide on pools, jobs and replicas. |
| How do I debug or extend it? | Trace a component through a validated operation and its named SQL function. Add a migration and targeted authorization test. Rerun the database and browser suites in a fresh seed. |

| Legal, ethics and ownership question | Answer to defend |
| --- | --- |
| Can eLitmus repurpose the database automatically? | Treat recruiting as a distinct purpose and require review of applicable basis and channel permissions. UNFOLD registration is voluntary and independent. |
| How are dating preferences protected? | Only the owner's profile and authorized matching logic receive private preference fields. Peers see a narrow card and information about shared attributes. Users can pause or delete. |
| How are minors, fraud and abuse handled? | Birth date is declared and checked by Auth and the application. Reporting allows underage, spam and impersonation categories. Blocks terminate access. Independently verified age and staffed investigations need launch work. |
| What legal work remains? | Assess DPDP commencement, platform role, consumer and outreach rules. Establish operator, grievance process, retention, breach response and vendor terms. |
| What was done by the candidate and by AI? | The brief supplied product direction. AI assisted with implementation, docs, tests and art. Verify and own decisions after review. Do not claim research or personal implementation that did not happen. |
| Trade-offs and what next? | Stable daily sets simplify evaluation. The seven-screen grouped setup consolidates related inputs. One photo per member and simple city eligibility reduce scope. Test friction and safety before adding ranking complexity. |

## Submission answer bank

- **Describe the problem.** Adults with busy working lives may want a smaller, more comprehensible dating experience and steadier control over sharing.
- **Explain your solution.** Up to three explained introductions, mutual interest, independent scenario answers, optional version-specific photo release and chat.
- **Explain go-to-market and revenue.** Build a consenting Bengaluru cohort through partners and referrals. Test optional premium controls at proposed prices, with safety and core interaction free.
- **Explain why your use of eLitmus data is appropriate.** The app uses separate registration and no recruitment data. Any future invitation requires an independent permissions and legal review.
- **Explain your technical risk or trade-off.** Centralize access and pair state in PostgreSQL so the API and Realtime cannot bypass it. External delivery, independent verification and marketplace density still need real-world validation.
- **Working app and GitHub.** Enter the verified hosted and GitHub URLs after setup. Use the actual evaluator credentials and note the simulation.
