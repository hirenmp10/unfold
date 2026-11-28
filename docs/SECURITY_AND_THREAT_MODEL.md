# Security and threat model

| Threat | Implemented control | Launch hardening |
| --- | --- | --- |
| Unauthorized profile or preference access | Caller-scoped RPCs, table grants closed, RLS, separate discovery projection, cohort filter | Review schemas after each migration and monitor abnormal access volume |
| Photo bypass or unwanted sharing | Private objects, version-specific consent after a preview, eligibility rechecked before serving bytes, metadata stripping, and no-store responses | Incident workflow for non-consensual imagery, object orphan cleanup and upload abuse review |
| Chat intrusion | Database checks membership, pair state and chat state on read and write. Realtime SELECT policy follows the same rules | WebSocket load testing, revocation and telemetry checks, published retention |
| Fake profiles, impersonation and minors | Adult age declaration with server and database validation, reports, suspend and restore | Review age assurance, appeals, staff coverage and abuse response |
| Harassment and spam | Block closes the pair and retires interests. Send retries deduplicate. Reports capture selected evidence and serialize against deletion. | Invest in trust staffing, spam detection and response expectations |
| Scraping and account takeover | Protected actions, capped discovery, no public user search, recent provider recovery proof, Auth rate controls and session refresh | Per-account and per-IP anti-abuse controls, strengthened moderation auth, external review |
| Malicious uploads | Type allowlist, streaming byte limit, decoded format and pixel limits, re-encoding, per-account upload quota | Monitor CPU/size, scan where appropriate and review Sharp updates |
| Misuse of moderator role | Database role check, cohort scope, report-linked evidence only and an action audit trail | Managed moderator accounts with MFA, separate duties, alerts and periodic access reviews |
| Injection and browser risks | Parameterized RPCs, React escaping, origin checks, cookie security on HTTPS, CSP, clickjacking and MIME-sniffing headers | Upgrade CSP to a nonce-based policy and run independent accessibility and security reviews |

Environment variables hold secrets. Service credentials remain server-only and are used for photo bytes and both phases of account deletion. Seeded credentials are protected by an Auth table trigger. The recovery endpoint requires a server-verified recent recovery method and ends provider sessions after success. Existing bearer JWTs remain subject to provider expiry and revocation rules. Avoid logging request bodies, personal attributes or provider errors. A public demo never shares access to records in the real-member cohort. Keep deployment accounts, service credentials and logs limited to maintainers.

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
  A->>App: Review the current private photo
  A->>DB: Agree to share the reviewed version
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

Blocking denies future reads and writes. Recipients may keep copies of content they already received. Photo bytes are never fetched through a publicly visible storage URL. Text transport depends on HTTPS and platform at-rest protections.
