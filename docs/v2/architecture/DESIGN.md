# Architecture decisions and target design

## Context and containers

```mermaid
flowchart LR
 Staff --> StaffUI[Calendar and personal tools]
 Manager --> AdminUI[Administration routes]
 StaffUI & AdminUI --> Auth[Supabase Auth]
 StaffUI & AdminUI --> Rest[PostgREST and RLS]
 AdminUI --> API[Node account API]
 Widget --> API
 API & Rest --> DB[(PostgreSQL)]
 DB --> Realtime --> StaffUI
 DB --> Worker --> Provider[Push provider]
```

Caddy terminates HTTPS. The staff and administrative layouts share the same React application, session gate, organization and service worker. The existing worker, account service and database remain the only deployed application services. Legacy URLs resolve into the appropriate portal.

## Components and authorization

```mermaid
flowchart TD
 Login --> Password --> Session
 Session --> MFA{Required assurance?}
 MFA -->|Enroll or challenge| Authenticator --> Session
 MFA -->|Satisfied| Portal
 Portal --> RPC --> Principal[Active tenant and live session]
 Principal --> Capability[Role and validity within branch]
 Capability --> Visibility[Current record visibility and ownership]
 Visibility --> Version[Lock and compare version]
 Version --> Mutation[Write current record and revision in one transaction]
```

## Logical database

```mermaid
erDiagram
 ORGANIZATION ||--o{ PROFILE : contains
 PROFILE ||--o{ MEMBERSHIP : joins
 BRANCH ||--o{ MEMBERSHIP : includes
 PROFILE ||--o{ ROLE_ASSIGNMENT : receives
 ROLE ||--o{ ROLE_ASSIGNMENT : scopes
 ROLE ||--o{ ROLE_PERMISSION : grants
 PERMISSION ||--o{ ROLE_PERMISSION : defines
 EVENT ||--o{ EVENT_AUDIENCE_USER : shares
 EVENT ||--o{ EVENT_AUDIENCE_BRANCH : shares
 EVENT ||--o{ EVENT_PARTICIPANT : includes
 RECORD_CATEGORY ||--o{ ADMIN_RECORD : classifies
 ADMIN_RECORD ||--o{ RECORD_REVISION : versions
```

## Record lifecycle

```mermaid
stateDiagram-v2
 [*] --> Draft
 Draft --> Published: direct publication
 Draft --> Review: submit
 Review --> Published: assigned reviewer
 Review --> Draft: return
 Published --> Archived
 Archived --> Draft: restore
```

## Decisions

| Decision | Prior limitation and alternatives | Selection and trade-off | Compatibility, migration and verification |
|---|---|---|---|
| Scoped grants | A profile permission applies throughout all member branches. A full immediate replacement could misinterpret historical grants. | Introduce time-bounded catalog roles with tenant and branch references. Keep existing privileged account workflows during expansion. | Existing rights remain effective. Regression-test inactive, expired, revoked, foreign and private records before replacement. |
| Event links | Arrays lack referential constraints. An immediate column removal breaks RPC, widget and reminder clients. | Project legacy writes into typed junctions under a single transaction. Keep a candidate visibility evaluator for proposed edits. | Backfill distinct links using original IDs. Switch stored reads after parity checks. No independent junction writes or destructive contraction. |
| History | Audit field names cannot reconstruct a revision. Whole-database snapshots grant excessive visibility. | Retain selected business fields, actor and version; restrict historical reads independently. | Baseline current versions only. Never fabricate pre-migration versions. Test stale updates, retention and private rows. |
| Administration | Staff navigation mixes calendar and management tools. Separate applications would duplicate identity and client state. | Use two layouts and lazy administration modules in the existing SPA. Generic records remain independent of appointments. | Keep bookmarked routes, authorize every database operation and verify both layouts with existing sessions. |
| Recurrence | Existing independent instances retain IDs, reminder leases and individual edits. Unbounded expansion is unsafe. | Keep bounded materialized occurrences, local wall-clock rules and explicit series membership. | Unknown old series patterns remain unspecified. Group edits require a complete authorized version vector and a transaction. |
