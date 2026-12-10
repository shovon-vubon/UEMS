# UEMS implementation plan

| Phase | Implementation and verification |
| --- | --- |
| Foundation | Initialized an empty Git workspace, React and TypeScript, Vite, Tailwind, React Router, TanStack Query, React Hook Form, Zod, lint, formatting and test tooling. |
| Database and Auth | Applied local Supabase migrations, provisioned a fictional organization and verified username login, tenant isolation, scoped editing and TOTP with live Auth. |
| Calendar | Implemented five views, range fetching, date navigation, persisted branch filters, finite recurring occurrences, rescheduling, status changes, archiving and optimistic concurrency. Verified all five views in Chromium. |
| Collaboration | Verified creation and edits across separate live user sessions on desktop and mobile. RLS and version conflicts have independent SQL tests. |
| Tasks | Implemented branch and individual assignments, deadlines, task status, reminders, linked events and calendar overlays. Verified assignment and completion through the UI. |
| Reminders | Implemented durable claims, delivery attempts, retries, endpoint expiry, cancellation/rescheduling, personal reminders, snooze and acknowledgement. Tested SQL scheduling and a deterministic push transport. |
| PWA | Added manifest, icons, installation guidance, service worker, read-only offline fallback and opt-in IndexedDB agenda. Browser tests cover connectivity transitions. |
| Administration | Implemented account, branch and organization management, role delegation, settings, report printing/CSV, audit and retention. |
| Verification and deployment | Built the production frontend and all three Docker images. Type checking, ESLint, 20 Vitest checks and 12 Playwright scenarios passed. Three desktop integrations skip their mobile duplicates. Tablet coverage exercises the responsive layout. |
| Native companion | Built the Kotlin/Glance debug APK and passed both Android JVM tests. Documented the future iOS WidgetKit integration. |

## Remaining environment verification

- Physical Android and iPhone installation, notification display, background timing and permission handling.
- Android launcher placement, manual refresh and event tap-through on a paired HTTPS device.
- Production DNS, certificates, live hosting, restoration rehearsal and independent security authorization.

## Decisions

- The trusted Node account API and worker run inside the private deployment network. They share the Supabase database and use service-role credentials only on the server. PostgreSQL owns authorization and scheduling.
- FullCalendar uses its free plugins and Luxon timezone adapter. The same timezone engine handles event forms, recurrence and reports.
- The demonstration has five organizational branches plus a Forecast Events category. Recurrence expands into a bounded set of daily or weekly occurrences to support independent changes and cancellations.
- Attachments are disabled. Offline calendar previews require explicit organizational, event and device permission. Native alarm-clock delivery and iOS WidgetKit are outside the web release. The Android widget uses independently revocable pairing credentials scoped to its agenda endpoint.

The [follow-up review](docs/READINESS_REVIEW.md) covers PROJECT_SPECIFICATION.md. Migrations 016 through 018 follow the original fifteen. See the review for verification status and unresolved deployment requirements.

The December 10 [Phase I engineering report](docs/remediation/FINAL_ENGINEERING_REPORT.md) and [verification results](docs/remediation/FINAL_TEST_RESULTS.md) supersede the historical counts above for the current stabilization branch.

## Version 2.0

See [V2 architecture](docs/v2/SYSTEM_ARCHITECTURE.md), [migration verification](docs/v2/MIGRATION_VERIFICATION.md) and [release evidence](docs/v2/TEST_RESULTS.md). The V2 migration sequence ends at 202612100013. The [V2.1 plan](docs/v2/V2_1_FEATURE_EXPANSION_PLAN.md) covers further authorized administrative expansion.
