# UNFOLD interface redesign

The redesign uses Fraunces and Manrope, an original petal illustration, and a plum, rose, peach, lavender, and ivory palette. Controls use visible focus rings and motion follows the system's reduced-motion preference.

## Before and after

| View | Previous release | Redesigned production |
| --- | --- | --- |
| Desktop landing | [Before](https://github.com/hirenmp10/unfold/blob/97608c28a40ea37bef2c56fd1af65179e4621314/docs/screenshots/landing.webp) | [After](screenshots/landing.webp) |
| Mobile landing | [Before](https://github.com/hirenmp10/unfold/blob/97608c28a40ea37bef2c56fd1af65179e4621314/docs/screenshots/mobile.webp) | [After](screenshots/mobile.webp) |
| Discovery | [Before](https://github.com/hirenmp10/unfold/blob/97608c28a40ea37bef2c56fd1af65179e4621314/docs/screenshots/discover.webp) | [After](screenshots/discover.webp) |

The production captures use the fictional evaluator environment. See [login](screenshots/login.webp), [account chooser](screenshots/evaluator.webp), [mobile journey](screenshots/journey-mobile.webp), [mutually authorized photo reveal](screenshots/photo-reveal.webp), and [messages](screenshots/messages.webp). [Hosted capture archive](https://github.com/hirenmp10/unfold/actions/runs/46862649848)

## Changes by surface

- **Landing and footer.** An arched editorial photograph, layered conversation cues, and lightweight petal motion introduce the product. The three feature explanations open by pointer or keyboard.
- **Login and evaluator demo.** Larger form targets, busy indicators, and distinct account cards clarify where to start and which identity to use.
- **Home, Discover, and Connections.** Editorial headings, compatibility rings driven by actual scores, expandable explanations, and interest chips carry the profile-first design across member views.
- **Match, scenarios, and photo reveal.** Motion accompanies a confirmed connection and server-authorized photo display. The journey uses a checked progress track, clear answer choices, and captions for authorized portraits.
- **Messages.** Conversation cards, distinct bubbles and timestamps, and a responsive composer use the existing message history. The loading and empty treatments reflect real states.
- **Navigation and smaller screens.** Desktop uses a persistent side rail. Mobile uses a safe-area-aware bottom bar with two rows at narrow widths so all destinations stay readable.

## Verification

The production browser checks inspected Home, Discover, Connections, Messages, Profile, Settings, Plus, moderation, the match journey, login, demo and landing at 360, 390, 768, and 1440 pixels. The Git comparison against checkpoint `97608c2` confirmed zero changes to the database and migrations, authorization, API and auth routes, backend services, and dependency lockfile. The browser suite exercises the two-user journey, independent consent and withdrawal, Realtime delivery and retry deduplication, reporting and blocking. [Hosted browser verification](https://github.com/hirenmp10/unfold/actions/runs/46862649848)

Shared evaluator accounts still share progress. The compact layout was checked in Chromium viewport emulation. Native iOS safe-area behavior was not tested on hardware.
