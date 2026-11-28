# Database design

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : owns
  PROFILES ||--o| PREFERENCES : configures
  PROFILES ||--o| PROFILE_MEDIA : uploads
  PROFILES ||--o{ CONSENT_RECORDS : records
  PROFILES ||--o{ DAILY_SETS : views
  DAILY_SETS ||--o{ DAILY_RECOMMENDATIONS : contains
  PROFILES ||--o{ RECOMMENDATION_ACTIONS : decides
  PROFILES ||--o{ MATCHES : participates
  SCENARIOS ||--o{ MATCHES : assigned
  MATCHES ||--|{ JOURNEY_PARTICIPANTS : has
  MATCHES ||--o{ MESSAGES : includes
  PROFILES ||--o{ BLOCKED_USERS : blocks
  PROFILES ||--o{ REPORTS : submits
  REPORTS ||--o{ MODERATION_ACTIONS : audited
  PROFILES ||--o| SUBSCRIPTIONS : simulates
  PROFILES ||--o{ PRODUCT_EVENTS : generates
```

Profile identity and preferences are separate. Bounded, fixed-choice arrays hold values, interests and availability in one preferences row. One photo pointer records an immutable object version. The match and its two participant rows replace a redundant conversation membership table. Scenarios contain reusable questions and options.

Private application tables enable RLS and grant no raw authenticated read or write. Approved functions project an owner, an eligible profile card, or two-party content. Messages grant authenticated SELECT on the member-facing columns subject to active, unblocked membership and an unlocked conversation. The retry identifier stays private and the message sender must exist in the match participant table. These grants also constrain Postgres Changes subscriptions. Storage has a private bucket and no member access policy. The service-only media pointer update follows a verified and normalized upload.

Indexes cover candidate pool, direction of interest and blocks, recent messages, and the moderation queue. A daily-set primary key and three-slot constraint cap recommendations. The ordered pair unique constraint and transaction lock prevent duplicate matches. Profiles, photos, conversations, events and private data are deleted through the Auth identity and explicit storage cleanup. Safety records retain category, status and timing. Subject or reporter deletion redacts notes and evidence and nulls the corresponding profile reference. Report writes and deletion lock the affected profiles before changing evidence. Blocks record a revocation timestamp on both pending interests and close the pair. Ended history omits current profile names and peer IDs. Block lists show the names recorded when the blocks were created.
