# Architecture

```mermaid
flowchart LR
 Browser[React PWA] -->|username and password| API[Account API]
 API --> Auth[Supabase Auth]
 Browser -->|JWT and RLS| DB[(PostgreSQL)]
 DB -->|revision only| RT[Supabase Realtime]
 RT --> Browser
 DB --> Queue[Persistent notification jobs]
 Worker -->|claim and check access| Queue
 Worker --> Push[Browser push service]
 Push --> SW[Service worker]
```

The account API maps the globally unique username to a random Auth identifier under accounts.invalid. Supabase stores password hashes and issues session tokens. The browser exchanges the returned session for access to PostgREST and Realtime. Verified TOTP factors require an elevated session for protected records. Password authentication alone can initiate the challenge.

Profiles belong to one organization and can hold multiple branch memberships. Composite foreign keys constrain relationships. Database policies evaluate the active profile, role, branch and audience on reads. A private event is visible only to its creator. Organization administrators manage non-private records in their tenant. Event changes pass through a version-checked transaction. Finite recurring events have a shared series identifier and independently editable occurrences.

Each data mutation updates an organization revision. Subscribers refetch authorized rows, including after reconnect. A periodic refresh recovers missed invalidations. Read access for a disconnected client can only reflect the last verified state. Offline access requires an organization expiry, device opt-in and explicit event-level approval. IndexedDB holds only titles and start times of eligible organization-wide events. Logout clears the local agenda.

Database triggers reconcile pending reminders with event changes. Workers lease due jobs with SKIP LOCKED, check access again, submit a generic payload per subscription and record attempts. The notification centre records acknowledgements independently. Browser notifications use a stable tag. A crash after a provider accepts a push but before the worker records acceptance can cause a repeat submission.

Changes to organization settings and batched notifications publish tenant revisions. A change during a pending refresh schedules a trailing read. The database marks an authorized inbox read in one statement. Worker retention retries independently of reminder dispatch.
