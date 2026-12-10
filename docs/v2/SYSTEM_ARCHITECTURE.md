# System architecture

UEMS 2.0 is a modular monolith with a React browser client, PostgreSQL/Supabase Auth and a private Node account API. A separately scheduled worker uses the same database. The staff and administrator experiences share authentication, tenant selection, revision signals and session cleanup. The runtime dependencies and deployment topology match V1.1.

The [architecture decisions and diagrams](architecture/DESIGN.md) cover the system context, deployment containers, session flow, decision path, entities, lifecycle and migration trade-offs. The [module architecture](MODULE_ARCHITECTURE.md) maps routes and actual source boundaries. The [data dictionary](DATA_DICTIONARY.md) records the installed physical schema. The [migration plan](MIGRATION_PLAN.md) describes the compatibility window.

| Boundary | Authority | State crossing the boundary |
|---|---|---|
| Browser ? account service | Supabase password verification or validated bearer plus caller-scoped profile | Username/password only for sign-in. Protected account operations use the server-only credential after authorization. |
| Browser ? PostgREST | Current principal, RLS and narrowly granted transactions | Calendar ranges, typed links, versioned edits, role decisions and bounded history |
| Database ? browser | Tenant-specific RLS on revisions | Content-free change signal. Client refetches currently visible records. |
| Worker ? push provider | Leased job and recipient eligibility check immediately before submission | Opaque notification identifier. Reading and acknowledgement are separate operations. |
| Widget ? API | Independently revocable, hashed, expiring pairing token | At most four current, visible agenda entries, organization timezone and a creation affordance. |

No confidential source material, deployment credentials or user sessions belong in architectural examples or telemetry.
