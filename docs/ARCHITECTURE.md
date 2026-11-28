# Architecture

UNFOLD is a Next.js modular monolith with Supabase. Pages render on the server, while browser components own forms, user feedback and the small amount of live interaction. Services validate requests and pass the user’s session to narrowly scoped database functions. SQL performs authorization immediately before each sensitive read or write.

```mermaid
flowchart LR
  Browser --> Next[Next.js server and client]
  Next --> Auth[Supabase Auth]
  Next --> RPC[PostgREST RPC]
  RPC --> DB[(PostgreSQL)]
  DB --> Live[Supabase Realtime]
  Live --> Browser
  Next -->|Service credentials after access check| Storage[Private Storage]
```

```mermaid
sequenceDiagram
  actor Member
  participant App as Next.js
  participant Auth as Supabase Auth
  participant DB as PostgreSQL
  Member->>App: Register with declared birth date
  App->>App: Validate inputs using Zod
  App->>Auth: Sign up with declaration
  Auth->>DB: Insert user and run account trigger
  DB-->>Auth: Create private profile or reject
  Auth-->>App: Session or confirmation requirement
  App-->>Member: Cookies or email instruction
  Member->>App: Request a protected page
  App->>Auth: Verify authenticated identity
  App->>DB: Resolve own profile and page data
```

The match pair is always ordered by UUID. A transaction advisory lock serializes decisions and mutations for the pair. A pair operation also locks the two profile rows for shared reads in their canonical order, so a competing suspension or settings write is ordered with the operation. The unique match constraint protects against duplicate pairs. Retrying the same interest returns the same active match.

## Scaling proposals

| Active profiles | Likely approach |
| --- | --- |
| 100 | Apply indexed city/cohort filtering on demand. Qualitatively inspect empty batches. Keep human moderation direct. |
| 10,000 | Use query plans and per-city cardinality metrics. Add monitoring, rate-limit tuning, retention jobs and a measured moderator rota. |
| 100,000 | If needed, precompute filtered city or preference pools and schedule generation in waves. Add background queues and Postgres connection pooling. Evaluate short-lived caches for eligibility-independent data. |
| 1,000,000 | Benchmark candidates and peak chat fan-out separately. Partition high-volume event/message records as warranted, consider read replicas for aggregate queries and model operational staffing. Keep immediate blocks and permissions on a consistent data path. |

Precomputation and replicas are proposals. Measure database CPU, heap reads, batch coverage, WebSocket connections, moderation turnaround and storage/egress. Cache invalidation requires particular care for photo and message authorization.
