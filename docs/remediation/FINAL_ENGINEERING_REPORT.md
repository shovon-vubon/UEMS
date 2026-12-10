# Phase I engineering report · 10 December 2026

## Executive summary

The existing calendar, Supabase Auth identity, PostgreSQL store, notification worker and Glance widget were retained. Changes close the two ordinary task write paths that previously allowed silent overwrites, restrict contradictory viewer permissions, add enforceable tenant MFA and narrow access to private build configuration. Database changes were exercised only on isolated fictional data. Production release requires coordinated migration, MFA rollout and operational verification.

| Register or test measure | Count |
|---|---:|
| Findings and investigated hypotheses | 16 |
| Critical / high / medium / low | 0 / 8 / 8 / 0 |
| Corrected | 13 |
| Deferred | 1 |
| Not reproduced or externally unverifiable | 2 |
| Final tests passed / failed / skipped | 43 / 0 / 4 |

Priorities include the two investigated hypotheses. R15 is a potential exposure requiring verification; its priority is not evidence of credential disclosure. Each finding has source evidence, root cause, correction and residual risk in ISSUE_REGISTER.md.

## Original condition and changes

Baseline 0c73049 already enforced live-session checks, tenant RLS, event revision checks, durable reminder leases and opt-in offline caching. The principal gaps were unversioned task writes, unenrolled privileged operations, contradictory viewer grants, missing input checks and misleading persistence/error states.

- Security and database changes implement role and assurance enforcement, versioned task editing, finite schedules, push-key checks and authorized event links. Read CURRENT_PERMISSION_MATRIX.md, SECURITY_REVIEW.md and DATABASE_REVIEW.md for the effective boundaries.
- Calendar and task changes reject nonexistent DST wall times, confirm affected rows for settings and identify task creator and assignee. Completion is still explicit. The assessment concern about automatic event completion was not reproduced.
- History reads now run only on the appropriate screen, with deterministic ordering and 50 records per page. The larger synthetic calendar measurement used the existing index. No production latency or capacity claim follows from that run.
- The offline page clears visible entries on invalid expiry. Widget responses distinguish lost pairing from a service problem. The Android client clears matching invalid credentials. Local push-provider acceptance, reading and acknowledgement remain distinct states.
- Distribution checks found an ignored development .env and no private-value match in the scanned build. Exposure through a separately distributed archive remains unverified.

## Changed files

| Area | Files |
|---|---|
| Data and UI | src/data.ts, src/main.tsx, src/Operations.tsx |
| PWA and native | public/offline.js, public/sw.js, android-widget/app/src/main/java/org/uems/agenda/AgendaWidget.kt and Device.kt |
| API, environment and deployment | scripts/accounts.mjs, scripts/api.mjs, scripts/build.mjs, scripts/public-env.mjs, vite.config.ts, Dockerfile, docker-compose.yml |
| Ordered migrations | supabase/migrations/202612100002_stabilization.sql and 202612100003_input_integrity.sql |
| Tests | tests/database.test.js, tests/domain.test.ts, tests/offline.test.js, tests/public-env.test.js, tests/e2e/security.spec.ts, tests/e2e/workspace.spec.ts |
| Documentation | README.md, IMPLEMENTATION_PLAN.md and the twelve documents in docs/remediation |

## Verification and release decision

The baseline had 20 passing Vitest tests and 9 passing, 3 failing and 3 skipped browser cases. The corrected checkout passed 28 Vitest, 13 browser and 2 Android JVM tests; four redundant mobile provider scenarios were skipped. TypeScript, ESLint, production bundling, all three container builds and Android debug assembly passed. A disposable database restore, API readiness and worker cycle also succeeded. See BASELINE_TEST_RESULTS.md and FINAL_TEST_RESULTS.md for commands, intermediate failures and scope.

Auth administration and database updates still have a cross-service partial-failure window (R14). Deployment requires a tested identity-recovery process, matching migration/client versions and explicit MFA activation. Original archive custody, real push/launcher behavior, public TLS and off-host recovery require independent verification. A Windows native-module lock required a separate verification checkout. No live credentials were rotated or production data changed.

Start the next phase with normalized scoped permissions and explicit membership identity. Build audience/participant relationships and record revisions on that foundation. FUTURE_REDESIGN_PROPOSAL.md documents fifteen proposals, dependencies, migration risks and tests. MIGRATION_NOTES.md gives the staging and cutover sequence.
