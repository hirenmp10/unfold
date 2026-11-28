# Security and threat model

| Threat | Implemented control | Launch hardening |
| --- | --- | --- |
| Unauthorized profile or preference access | Caller-scoped RPCs, table grants closed, RLS, separate discovery projection, cohort filter | Review schemas after each migration and monitor abnormal access volume |
| Photo bypass or unwanted sharing | Private objects, current pair and version-specific permissions, bytes proxied without caching, normalization and metadata stripping | Incident workflow for non-consensual imagery, object orphan cleanup and upload abuse review |
| Chat intrusion | Database checks membership, pair state and chat state on read and write. Realtime SELECT policy follows the same rules | WebSocket load testing, revocation and telemetry checks, published retention |
| Fake profiles, impersonation and minors | Adult age declaration with server and database validation, reports, suspend and restore | Review age assurance, appeals, staff coverage and abuse response |
| Harassment and spam | Block closes the pair, per-member send and report limits, reports retain only explicitly selected message text | Invest in trust staffing, spam detection and response expectations |
| Scraping and account takeover | Protected actions, capped discovery, no public user search, Auth rate controls and session refresh | Per-account and per-IP anti-abuse controls, strengthened moderation auth, external review |
| Malicious uploads | Type allowlist, streaming byte limit, decoded format and pixel limits, re-encoding, per-account upload quota | Monitor CPU/size, scan where appropriate and review Sharp updates |
| Misuse of moderator role | Database role check, cohort scope, report-linked evidence only and an action audit trail | Managed moderator accounts with MFA, separate duties, alerts and periodic access reviews |
| Injection and browser risks | Parameterized RPCs, React escaping, origin checks, cookie security on HTTPS, CSP, clickjacking and MIME-sniffing headers | Upgrade CSP to a nonce-based policy and run independent accessibility and security reviews |

Environment variables hold secrets. Service credentials remain server-only and are used for photo bytes and Auth deletion. Avoid logging request bodies, personal attributes or provider errors. A public demo never shares access to records in the real-member cohort. Keep deployment accounts, service credentials and logs limited to maintainers.

```mermaid
stateDiagram-v2
  [*] --> Connected
  Connected --> IcebreakersShared: two icebreakers
  IcebreakersShared --> ScenarioShared: two scenario answers
  ScenarioShared --> Chat
  Connected --> Chat: two skip choices
  ScenarioShared --> PhotosShared: two current photo consents
  PhotosShared --> ScenarioShared: withdraw or replace photo
  Connected --> Closed: end or block
  IcebreakersShared --> Closed: end or block
  Chat --> Closed: end or block
  PhotosShared --> Closed: end or block
```

```mermaid
sequenceDiagram
  actor A
  actor B
  participant DB
  participant App
  participant Storage
  A->>DB: Agree to share current photo
  DB-->>A: Permission saved, only one choice
  B->>DB: Agree to share current photo
  A->>App: Fetch B photo for this match
  App->>DB: Authorize current pair and both versions
  DB-->>App: Authorized private object key
  App->>Storage: Download with server credentials
  App->>DB: Recheck current permission
  App-->>A: Stream bytes with no-store
```

```mermaid
flowchart LR
  Cookie --> VerifiedAuth
  VerifiedAuth --> PairMembership
  PairMembership --> ActiveAndUnblocked
  ActiveAndUnblocked --> ChatUnlocked
  ChatUnlocked --> ReadOrRateLimitedWrite
```

Blocking cannot recall content already downloaded or displayed in another browser. Photo bytes are never fetched through a publicly visible storage URL. Text transport depends on HTTPS and platform at-rest protections.
