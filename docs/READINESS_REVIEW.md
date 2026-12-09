# UEMS release readiness review

**Decision:** ready for staging and a supervised pilot using fictional data. Production approval also requires device, recovery, security and capacity testing. PROJECT_SPECIFICATION.md restores the original supplied master specification byte-for-byte.

## Verification evidence

| Check | Observed result |
| --- | --- |
| Clean dependency installation, TypeScript, ESLint, Vitest and Vite production build | Passed using Node 24.16.0 and the npm lockfile. Vitest passed 20 tests across four files, including a 503-row bulk-read regression. |
| Direct API permissions and reminder lifecycle | Live local requests under administrative, branch editor, standard and viewer identities exercised audience visibility and edit permissions. A reschedule replaced pending reminder IDs and moved their due times to the expected offsets. Cancellation removed pending reminders and produced the expected cancellation recipients. |
| Responsive inspection | Reviewed rendered views at 412 × 839, 820 × 1180 and 1280 × 720 in Chromium. Phone and tablet coverage used emulation. |
| Browser suite | After migration 018 and Docker recovery, the full suite passed 12 scenarios in 1.1 minutes. Three duplicate mobile checks were intentionally skipped and their desktop equivalents passed. The run included real-time synchronization, worker dispatch, MFA, widget revocation, and offline reconnect. |
| Container build | Final web, API and worker images built. Compose configuration and Caddy configuration in the built image validated locally. |
| Production PWA | Chromium signed in and opened the calendar from the built bundle. The service worker controlled the page, the standalone manifest loaded and its icons responded. A scan of the distribution found no local service-role key, VAPID private key or demo administrator password. |
| Android | Debug and unsigned release APK assembly passed. Both JVM tests passed in each build variant. Debug and release lint completed with zero errors and three warnings per variant covering target API 35, a redundant resource version qualifier and an optional monochrome launcher icon. The run used checksum-verified copies of two Google Maven dependencies after repeated download timeouts. Physical launcher behavior and managed signing remain unverified. |

## Findings and repairs

| Area | Finding | Repair |
| --- | --- | --- |
| Auth and roles | Protected database access could outlive a removed Auth session. Several application RPCs retained unnecessary anonymous execute grants. | Access now requires a live session owned by the token subject, MFA assurance and an active profile and organization. Browser RPC grants are explicit. Local catalog checks confirmed that anonymous and authenticated roles lack schema creation, queue-claim and account-provisioning privileges. |
| Concurrent editing | A missing expected version weakened conflict checks. Open details could display an old event. Multiple refreshes could share a query started before a later change. | Edits require a matching version. Read-only details follow the current query while the edit form preserves its original version. Overlapping invalidations trigger a trailing read. |
| Reminders | Ordinary event or task description edits could replace reminders and repeat assignment alerts. A delayed worker could submit an expired reminder. | Scheduling triggers distinguish descriptive edits from changes to time, recipients or status. Worker authorization checks include event end and task deadline. Pending reminders are superseded transactionally. |
| Worker | Retention failure delayed due deliveries, busy queues waited between recipients, and a failed one-shot run could exit successfully. | Retention retries independently. The worker drains available work and returns a failure status for failed one-shot runs. |
| Notifications | Future organization jobs could crowd the administrator's own inbox out of the 500-row window. Unread counts and mark-all-read covered only loaded rows. | Filter by recipient and due time before limiting. Database functions count and mark the entire authorized inbox. Bulk notification changes emit one revision per affected organization per statement. |
| Offline | A pending cache write could finish during logout. An already-open offline view could outlive its local session. | Session loss clears the agenda. A generation check fences overlapping writes. Offline rendering checks user identity and token expiry. Organization setting changes publish a revision. |
| Calendar, reports and UI | Reports could omit events already underway or include cancelled events as upcoming-important. Today advanced a week in agenda mode. Task overlays ignored several filters. | Reports use interval overlap and status checks. Wide reports have a horizontal scrolling region. Today advances one day, carried-over events group within the selected period, and task overlays respect the relevant search and filters. Dialogs have accessible names. |
| Administration | Password reset accepted values longer than login allowed. Some updates affecting zero rows appeared successful. Assignees could request unrelated status changes. | Reset uses the same upper bound as login. Branch and task edits confirm the modified row. Assignee status changes are limited to completion workflows. Settings validate timezone and default reminders in PostgreSQL. |
| Operations | A proxy could collapse sign-in throttling for all clients onto its own address. An internal URL override weakened the loopback fixture guard. | Caddy replaces the client-address header and the private API explicitly opts into trusting it. Browser tests and demo provisioning check both configured Supabase origins. |

## Coverage against the specification

| Sections | Implementation reviewed | Verification scope |
| --- | --- | --- |
| 1–6, 28–30 | Repository, shell, menus, lazy views, forms, styles and navigation | Chromium screenshots inspected for calendar, editing, settings and reports at desktop, tablet and mobile sizes. Page overflow was measured. Screen-reader conformance and performance at target concurrency require separate testing. |
| 7–9, 12, 23, 26–27 | Username service, provisioning, password resets, MFA, sessions, membership, SQL grants, RLS, organization isolation, audit and retention | Live local API tests and isolated PostgreSQL tests exercise complementary permission boundaries. Database catalog inspection checked sensitive service routines. Production operator controls require independent assessment. |
| 10–15, 22 | Calendar views, audience, recurrence, filters, tasks, event versioning and synchronization | Browser coverage includes five views, persisted filters and changes across distinct sessions. Recurrence is finite daily or weekly with independently editable occurrences. Every date boundary and grant combination has not been exercised. |
| 16–18 | Queue generation, claiming, retries, subscription expiry, acknowledgement and late dispatch | The live role test compares exact due times for two offsets for each authorized recipient before and after a move, then checks cancellation. Transport tests simulate acceptance, temporary failure, expiry and duplicate suppression. |
| 19–21 | Manifest, service worker, opt-in IndexedDB agenda, native pairing and widget | Browser coverage includes offline fallback, reconnect, opt-in filtering and logout. Android debug assembly and JVM tests ran. Actual OS push display, installation and launcher behavior require hardware. WidgetKit remains a future integration. |
| 24–25, 31–36 | Administration, reports, exports, fictional fixtures, test infrastructure and deployment | Local workflows cover account/branch creation, task completion and acknowledgement reporting. Deployment materials cover private hosting, HTTPS and recovery. Production hosting and disaster recovery were outside the local run. |

## Security and functional limits

- The inbox displays the latest 500 due entries; audit history in the UI displays the latest 200. Unread count and bulk-read include all retained, accessible due entries. Calendar events are date-bounded. Validate inventory query limits and paging with realistic production data.
- A crash between external push acceptance and recording that acceptance can produce a repeat submission. A request already in flight can finish after cancellation. Stable browser tags and per-device attempt records reduce duplicate display. Acknowledgement is a separate user action.
- A disconnected device can retain approved data until local expiry. Launchers can retain rendered widget contents until refresh. Service-role holders and database operators can change database audit records. Independently administered audit storage is necessary where operator tamper evidence is required.
- Attachments are disabled. Rate limiting is per API process. Multi-replica deployments require shared rate limiting and a correctly configured trusted ingress. The review establishes neither formal security certification nor a capacity rating for 20–100 concurrent users.

## Remaining production gates

1. Apply the entire migration chain before switching API, worker and frontend versions. Verify PostgREST can resolve the new RPCs. An intermediate mobile run encountered a missing inbox RPC when the frontend was updated before the database.
2. Configure production DNS, TLS/WSS, private service networking, Auth and MFA recovery settings, VAPID secrets, retention and monitoring. Remove provisioning credentials from runtime services.
3. Exercise installation, real push delivery, permission denial, device revocation, cancellation and background timing on approved Android and iOS devices. Test the Android launcher widget with a reachable HTTPS workspace.
4. Restore encrypted database and Auth backups into an isolated environment with outbound push disabled. Review pending jobs, measure recovery time, and test concurrency and worker lag with realistic recipient counts.
5. Obtain independent security assessment and organizational authorization before using confidential information. Sign and validate any managed Android release separately.
