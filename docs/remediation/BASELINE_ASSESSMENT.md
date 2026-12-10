# Baseline assessment

The starting point was a clean improvement/uems-stabilization at 0c73049. The tracked source includes nineteen migrations through 202612100001_widget_cards.sql. README.md, IMPLEMENTATION_PLAN.md and docs/READINESS_REVIEW.md describe the existing calendar workflows and previous verification. This review distinguishes fresh runs from that prior evidence.

| Classification | Source and finding |
|---|---|
| Existing correct implementation | React Router and FullCalendar use a Supabase-backed workspace. Events are range-filtered, edited through a versioned PostgreSQL transaction and refreshed by organization revision signals. |
| Existing correct implementation | Node account API uses Supabase Auth, scoped profile lookup and service-only provisioning. The worker claims persistent jobs and records provider attempts. Authenticated SQL reads use RLS. |
| Confirmed defect | Task updates use the row ID alone. A later writer can replace an earlier edit. Organization settings do not check whether an update affected a row. |
| Confirmed security weakness | Explicit write grants on viewer profiles feed role-independent checks. MFA is checked for enrolled accounts, while unenrolled administrators can operate at AAL1. |
| Potential risk requiring verification | Local private credentials exist in an ignored environment file. Archive distribution outside Git cannot be inferred from this checkout. |
| Architectural recommendation | Measure inbox and audit pagination, worker lag and revision-driven request volume at deployment scale. |
| Missing feature | Full revision history and mandatory privileged enrollment rollout controls were absent at baseline. |

Android Glance renders four authorized agenda items, fetches over HTTPS in release and encrypts the pairing token with Android Keystore. Offline browser previews use IndexedDB with organization, event and device opt-in. Caddy proxies the private Node API and serves built assets. Compose expects an external Supabase stack. Review security boundaries first, then transactional writes, clients, deployment and verification.
