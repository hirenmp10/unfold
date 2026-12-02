# UNFOLD beta feedback audit

The symptoms below came from the supplied anonymized tester summary. All state-changing verification used synthetic accounts, a loopback Supabase API, and the disposable local database. The frozen candidate UI was rebuilt separately for visual comparison. See [the audit and test evidence](AUDIT_2_1.md).

Priority uses P0 for access, safety or recovery, P1 for central product workflows, and P2 for usability. An item that would require a new screen, control, or design change is deferred under the UI freeze. Public registration remains invitation-gated.

| ID | Reported symptom and reproduction target | Priority | Investigation and result |
| --- | --- | --- | --- |
| B01 | Android warns when opening an extracted APK | P1 | Deferred with documented reason. The product serves a web app manifest and service worker. No signed native APK exists in the repository. Chrome verified desktop PWA installation. The extracted package and affected device were unavailable. |
| B02 | iPhone could not install from the browser | P1 | Implemented, awaiting physical-device verification. The beta manifest starts at the authenticated route and declares root scope. Direct Safari installation remains device-dependent. Instructions are in the private beta guide. |
| B03 | No unread number on the app icon | P1 | Implemented, awaiting physical-device verification. The candidate uses the supported Badging API, draws the count from an authorized unread RPC, and clears the badge on logout or restriction. SQL verified unread counts and blocked connections. |
| B04 | Message alerts arrived late or were missing | P0 | Fixed and verified for in-app delivery. The in-app list used a 25-second poll and sorted by match creation. The candidate subscribes to account-scoped revision events, falls back to polling, and orders by actual activity. The existing notification centre still provides the in-app fallback. Background Web Push is deferred with documented reason. It needs an approved permission and preference UI and a dedicated delivery integration. |
| B05 | Pages slowed as the beta grew | P1 | Unable to reproduce after documented investigation. Timed warmed requests with synthetic accounts and ran bounded concurrency checks. The measurements do not establish a load-dependent production cause. |
| B06 | Interest and updates from other users took time | P0 | Fixed and verified. The account screens held their initial server snapshot. The candidate uses an RLS-filtered signal and authoritative refetch, with automatic fallback for visibility, reconnect and missed events. |
| B07 | Frequent manual refresh | P0 | Fixed and verified. Discover previously left a daily set empty after an early visit, and Connections kept a snapshot until button use. The candidate backfills unfilled slots and reconciles both views automatically. |
| B08 | Generic error screen | P0 | Fixed and verified for the tested offline transition. A provider network or 5xx failure could be classified as missing credentials. The candidate distinguishes transient failures from confirmed sign-out and uses the existing retry surface. New error layouts are deferred with documented reason. |
| B09 | Partial rendering on a slow network | P0 | Unable to reproduce after documented investigation in the Chromium production build with synthetic users. The candidate adds bounded requests and focus or reconnect reconciliation. A complete device and network matrix remains open. |
| B10 | Images fail on an interrupted connection | P1 | Fixed and verified. The old image failure state lasted until a page reload. The candidate retries once automatically and again on reconnect without caching protected images or changing server authorization. |
| B11 | Mobile navigation felt crowded | P2 | Deferred with documented reason. The existing navigation was exercised at mobile, tablet and desktop sizes. The audit does not change its arrangement. |
| B12 | Settings layout and grids need work | P2 | Deferred with documented reason. The candidate preserves the settings layout and verifies the existing privacy and moderation controls. |
| B13 | Header text wraps | P2 | Fixed and verified for the existing public header. The pre-audit mobile header fix remains in the candidate. Public browser smoke ran at 360, 390, 768 and 1440 px. Further spacing and layout changes are deferred with documented reason. |
| B14 | Animations were too subtle | P2 | Deferred with documented reason. Animation styling and reduced-motion behavior remain part of the frozen design. |
| B15 | Relationship questions felt generic | P1 | Fixed and verified for scenario assignment and answer privacy. The candidate adds a catalog for new beta matches while preserving existing assignments and independent answers. New interactive tools and games are deferred with documented reason under the UI freeze. |
| B16 | Recommendations felt rule-based | P1 | Deferred with documented reason for the visible feature. The versioned beta discovery endpoint has a catalog affinity and recent-signal ranking layer, verified with synthetic preferences. A consent-gated provider rerank endpoint has no new consumer controls. The existing daily surface still uses its established score. Live provider reranking was outside the isolated run. |
| B17 | Missing Discover search | P1 | Deferred with documented reason for the visible feature. API tests cover eligibility, prefix queries and throttling. The audit adds no search field or filters to the frozen view. |
| B18 | Lower-compatibility profiles unavailable | P1 | Deferred with documented reason for the visible feature. The server Explore mode keeps hard eligibility and includes lower-scoring profiles in the synthetic test. The existing page has no Explore tab. |
| B19 | No way to reconsider a pass | P1 | Deferred with documented reason for the visible feature. API and SQL implement Reconsider and Undo Pass within the viewer’s eligibility set. The frozen page has no new controls. |
| B20 | Clicking the UNFOLD logo appeared to log a member out | P0 | Fixed and verified. Both authenticated logos used the public root. The candidate routes them to the correct member home, and an authenticated visit to the root resolves to the account shell. |
| B21 | PWA reopening asked members to sign in again | P0 | Implemented, awaiting physical-device verification. The manifest pointed to the public landing route. Cookie lifetime was implicit. The candidate launches at the protected home and uses server-managed persistent cookies. Local Chromium tests cover restart and refresh, with physical-device verification outstanding. |
| B22 | Remember me requested | P0 | Fixed and verified. The frozen candidate already contained the control. Unit and browser tests verify session-only versus persistent cookies and preserve explicit sign-out. |
| B23 | Photo upload still showed “No file chosen” | P1 | Deferred with documented reason for the visual change. The native file input is reset so the same file can be selected again. The saved image and backend state are separate from the file chooser. An alternate visual control requires approval under the UI freeze. |
| B24 | Photo cropping unavailable | P2 | Deferred with documented reason. Existing uploads still validate, resize and strip metadata server-side. Crop, zoom and rotation require visible controls. |
| B25 | Missing Change photo action | P2 | Deferred with documented reason for the dedicated control. The existing input supports replacement, and replacing or removing a portrait resets consent. |
| B26 | Save bio remains on screen after saving | P1 | Deferred with documented reason for the control label. The existing success notice confirms a save. The candidate preserves edits entered while a save is pending and tests reopening the persisted draft. |
| B27 | Missing Edit or Remove bio buttons | P2 | Deferred with documented reason. The frozen form can edit and clear a draft. The audit adds no visible control. |
| B28 | Private photo gallery and bio persistence were unclear | P1 | Fixed and verified for private persistence. The profile draft and gallery remain owner-only. Browser and SQL testing exercise persistence, denial to a different account, image retry and removal. New explanatory copy is deferred with documented reason. |
| B29 | Consumer beta shows eLitmus wording | P2 | Deferred with documented reason under the UI freeze. Some public FAQ and legal text still refers to the evaluator. The live evaluator remains separate. |
| B30 | Optional monochrome theme requested | P2 | Deferred with documented reason. The existing light and dark modes remain. A new theme is a design change. |
| B31 | Premium experience felt insufficient to use regularly | P2 | Deferred with documented reason. This is product and design feedback. The audit preserves the visual design and corrects underlying workflow defects. |

Actual test outcomes and the remaining deployment gate are recorded in the companion audit.

## Feature-candidate follow-up

The table above records the earlier UI-frozen stability audit. The rows below record the targeted follow-up on `unfold-v2.1-features`. Each browser check used synthetic data. SQL references are `tests/integration/beta-boundaries.sql` and `tests/integration/beta-features.sql`. Chromium write flows are in `tests/e2e/beta.spec.ts`. [Candidate results and paired screenshots](UNFOLD_2_1_FEATURE_CANDIDATE.md)

| ID | Candidate status | Change, reproduction and verification |
| --- | --- | --- |
| B01 | Implemented, awaiting physical-device verification | Install from Chrome using the verified site. The extracted APK and original device were unavailable. The documented distribution is the PWA with a maskable icon. |
| B02 | Implemented, awaiting physical-device verification | Follow the Safari Share menu instructions on iPhone. Chromium verified the manifest and installability. The original iPhone environment was unavailable. |
| B03 | Implemented, awaiting physical-device verification | Verify foreground and background icon counts on a supported device. The worker test proves a server count drives the API and blocked connections are excluded in SQL. Physical badge behavior remains open. |
| B04 | Fixed and verified for in-app delivery. Blocked by external authorization for live Push. | A stale in-app list formerly relied on a poll. Chromium confirmed message updates and reconnect. Push queue, encryption, settings, and generic copy passed local tests. VAPID-backed provider delivery remains open. |
| B05 | Unable to reproduce after documented investigation | Compared five warmed loads per route on both builds, plus bounded production GETs. The reported slow growth with member count remains unconfirmed. |
| B06 | Fixed and verified | Two independent Chromium sessions observed messages, typing and incoming interest. SQL verifies that discovery signals are visible only to the eligible member’s own city. |
| B07 | Fixed and verified | The newcomer appears automatically in an initially empty Discover page. The synthetic UI flow measured 842 ms. The daily set is reserved across Home and Discover. |
| B08 | Fixed and verified for the tested transient conditions | Offline startup showed a recovery surface. Reloading after reconnect restored Home without a spurious sign-out. |
| B09 | Unable to reproduce after documented investigation | Browser coverage includes an aborted gallery request and a message sent while the other session is offline. The original network environment remains unavailable. |
| B10 | Fixed and verified | Abort the first gallery read. Chromium restores the authorized image without a manual refresh. Upload interruption preserves the edit and allows retry. |
| B11 | Fixed and verified in Chromium | The beta uses five primary mobile links and a separate Settings icon. Matched 390 px screenshots and layout checks cover the new navigation. |
| B12 | Fixed and verified in Chromium | Privacy, notifications and account decisions are reachable from Settings. Paired captures and the 360, 390, 768 and 1440 px checks show the layout. |
| B13 | Fixed and verified at sampled widths | Check the header and account landmarks at those four viewport widths. The responsive sweep found no horizontal overflow. |
| B14 | Fixed and verified for candidate styling | Route transitions, action feedback and the match motif now use visible animations. The screenshots were captured with reduced motion, for which those animations are disabled by CSS. |
| B15 | Fixed and verified for optional activities | Open a matched journey and answer a card in one session. The peer sees no choice until submitting. SQL also exercises the two-choice guess and its reveal. Original questions remain on existing journeys. |
| B16 | Fixed and verified for hybrid ranking. Blocked by external authorization for live Gemini. | A Reading fixture prefers Films above a compatibility tie that the weighted feed previously gave to Fitness. Gemini is separately labeled and requires consent. |
| B17 | Fixed and verified | Search by first-name prefix and apply an intention filter in the UI. SQL checks blocked and hidden profiles and per-viewer throttling. |
| B18 | Fixed and verified | Explore showed both eligible fixtures, including the lower-ranked one. The browser exercised switching between curated and broader views. |
| B19 | Fixed and verified | Pass, Reconsider and Undo Pass are available in the UI. Browser evidence confirms the eligible reserved card returns after undo. |
| B20 | Fixed and verified | The authenticated logo and root resolve to Home in Chromium. |
| B21 | Implemented, awaiting physical-device verification | A persistent Chromium session started at authenticated Home after restart and renewed an expired synthetic token. Physical PWA startup remains open. |
| B22 | Fixed and verified | Browser and cookie tests distinguish session-only and remembered sign-in. Logout clears the authenticated session. |
| B23 | Fixed and verified | The old file chooser was reset by design. A labeled editor now shows crop preview, save result and a rendered saved image. |
| B24 | Fixed and verified | Zoom and rotate a loaded image, interrupt a save and retry. Chromium confirmed persistence. |
| B25 | Fixed and verified | Change the primary photo. The candidate shows the replacement and immediately denies the previous version’s consent. |
| B26 | Fixed and verified | Save a bio and reload. Chromium showed the private saved text in a read view with an Edit action. |
| B27 | Fixed and verified | Edit, cancel, reopen, then confirm removal. The UI returns to Add bio. |
| B28 | Fixed and verified | Private gallery and private bio have explicit visibility copy. Tests verify ownership, saved state and media denial to the other member. |
| B29 | Fixed and verified in the consumer routes | Removed evaluator references in beta landing, support, terms and privacy, and retained evaluator copy on the separate build. |
| B30 | Fixed and verified for candidate styling | The beta theme button cycles Light, Dark and Monochrome. Local preference persists in the same browser. |
| B31 | Deferred with documented reason for product impact | New activities, navigation, settings, motion, chat controls and profile editing are implemented. Repeat-use behavior needs new voluntary tester feedback. |
