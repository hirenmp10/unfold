# UNFOLD 2.1 hosted verification

## Codespace result

The owner reported that the updated protected gateway accepted the access code, signed in a fictional member and displayed recommendations in Chrome. A separate signed-out request on 5 December 2026 received HTTP 302 from the forwarder to `github.dev/pf-signin` before reaching the gateway. The connected GitHub account returned HTTP 403 when asked to access the Codespace. Independent confirmation of port visibility requires Codespace access. Both production beta and evaluator entry pages returned HTTP 200 to read-only checks.

## Independent evidence

- Candidate `1f8db5b` passed the final quality workflow and both focused WebKit runs with VAPID enabled. The earlier VAPID-enabled run stalled at the quiet-hours Save button. Device setup is now initiated by a separate **Manage device notifications** action. Both subsequent runs saved quiet hours successfully. This candidate change is separate from the owner's currently running Codespace build. [Quality checks](https://github.com/hirenmp10/unfold/actions/runs/47500385653) · [VAPID-enabled WebKit and gateway checks](https://github.com/hirenmp10/unfold/actions/runs/47500385430)
- The same hosted verifier completed in an isolated loopback gateway test with authenticated application and WebSocket traffic. It verified gated access, private-bio boundaries, photo consent and revocation, Realtime matching and chat, VAPID public key, unread counts, moderation boundaries, and removal of all three synthetic accounts. The owner's independently operated HTTPS Codespace has its own verification result.
- A separate disposable SQL check passed Explore pagination without duplicates, New's 30-day window, intention filtering, three stable daily picks, Search size bounds and throttling. Beta authorization and feature SQL passed, and all 12 synthetic preservation fingerprints matched.
- The full private-beta browser flow passed in Chromium, Firefox and WebKit. It exercised profile persistence and media recovery, version-bound photo consent, messaging after reconnect, synthetic administrator TOTP enrollment, restricted discovery, appeals and session persistence. The separate read-only public beta shell test also passed. [Private beta browser results](https://github.com/hirenmp10/unfold/actions/runs/47500477120)

## One command for hosted evidence

Run this in the existing Codespace checkout on `unfold-v2.1-release-verification` after the first build and fixture setup have completed.

```bash
git pull --ff-only && bash scripts/start-protected-preview.sh --verify-release
```

This mode reuses the owner-only `.unfold-preview/` directory, isolated database, credentials and compatible application build. It starts the updated gateway, verifies the forwarded HTTPS origin and removes temporary verifier accounts. A fresh preview can still be initialized with the launcher’s default mode.

The launcher repairs owner-owned, single-link state files to mode `600` before use and checks replacement files after writing. On failure, the terminal and private `.unfold-preview/verification.log` include the exact checkpoint, sanitized status or transport category, and relevant gateway upgrade checkpoints. The first scoped Realtime subscription is compared across the forwarded connection, loopback gateway and local Supabase connection. Only the forwarded result can clear the hosted gate.

An earlier hosted gate submission returned HTTP 403 after the access page loaded. A local relay reproduces that result when it changes or strips `Origin` and the verifier omits `Sec-Fetch-Site`. The updated verifier sends browser-equivalent metadata on writes and WebSocket upgrades. Regression coverage exercises both relay behaviors and confirms cross-origin denial. The exact Codespaces result still requires a hosted run. Copy only the build and tooling commits, PASS, OPEN, FAIL and cleanup lines into the release record. Failure diagnostics report the status, recognized relay or gateway and any known rejection category. [GitHub port forwarding](https://docs.github.com/en/codespaces/developing-in-a-codespace/forwarding-ports-in-your-codespace#using-command-line-tools-and-rest-clients-to-access-ports)

The check covers the access gate, cookie flags, sign-in, Home, role boundaries, invite-only registration, For You, Explore, Search, New, intention filtering, Reconsider, Undo Pass, refresh, compatibility explanations, profile editing, private bio, scoped Realtime, matching, scenario privacy, mutual photo consent and withdrawal, chat, unread counts, quiet hours, VAPID key format, reporting and moderation permissions. The script verifies that the Trust Centre denies an administrator session without MFA. Positive TOTP and appeal evidence comes from the isolated browser runs above.

## Physical Android and iPhone checks

Use the exact forwarded preview link in a top-level tab. Complete GitHub's **Continue** prompt if shown, then the UNFOLD access gate and fictional member sign-in. Keep the two fictional tester accounts separate and use only generated or existing synthetic portraits.

1. **Android Chrome.** Open Chrome's menu and choose **Install app** or **Add to Home screen**. Open UNFOLD from the app launcher, sign in from the installed app if needed, then fully close and reopen it. Verify Home opens, the wordmark stays within the account, and the app recovers after reconnecting. Keep Play Protect enabled.
2. **iPhone Safari.** Use Safari **Share → Add to Home Screen**, enable **Open as Web App** when offered and tap **Add**. Open UNFOLD from its icon and authenticate there if needed. Fully quit and reopen, then load Discover, search for the paired synthetic member, and verify authenticated Home via the wordmark. Web Push on iPhone requires iOS 16.4 or later and the Home Screen web app. [WebKit Web Push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
3. **Safari quiet hours and live changes.** In the installed app, set `22:00` to `08:00` with zone `Asia/Kolkata`, save, reopen and verify both values. Try an incomplete range and confirm the validation message. Complete a synthetic match, jointly reveal portraits, withdraw one consent and confirm the other device loses access. Check live typing, message delivery and reconnect.
4. **Actual Web Push.** From the installed app, choose **Manage device notifications** if shown, then **Enable on this device** and accept the OS prompt. Allow messages, choose quiet hours that exclude the current time, and send a new message from the other account. Repeat in foreground, with the app backgrounded, and with the recipient device locked. Expect generic text and no sender or message content. Verify the unread count increases and clears after opening the chat. Check any app icon indicator the OS or launcher supports, record its actual behavior, then disable notifications for that device and confirm a new message still appears in-app with no device alert. Repeat inside quiet hours and with the message category disabled to verify suppression.
5. Record the device, OS and browser version, test time, foreground or background state, exact checkpoint and result. Use redacted synthetic evidence only. A local VAPID check or DevTools-injected event is separate from provider delivery.

## Dependency advisory

The new npm advisory was **GHSA-3924-r96c-gp9w** with low severity and CVSS 3.7. The affected `minimatch@11.0.9` came from the development-only TypeScript ESLint parser path. Production-only audit found zero advisories. The lockfile updated just that dependency to the advisory's patched `11.0.10`; a fresh full lockfile audit reported zero advisories. [GitHub advisory](https://github.com/advisories/GHSA-3924-r96c-gp9w)

## Owner-only release requirements

- Provide the synthetic command's result and complete the physical checks. Codespace credentials stay inside the existing Codespace.
- For integrations that will be enabled, use the private configuration in the [provider handoff](UNFOLD_2_1_PREVIEW_HANDOFF.md#exact-private-provider-configuration). External SMTP delivery, live Google OAuth, Turnstile and Gemini reranking require owner-approved provider access. Keep public registration disabled.
- Keep production promotion on hold until the hosted and physical evidence is reviewed and the owner explicitly approves promotion. Additional expenditure for this round was ₹0.
