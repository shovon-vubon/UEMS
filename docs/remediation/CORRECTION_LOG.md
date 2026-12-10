# Correction log

| Stage | Engineering change and justification | Evidence |
|---|---|---|
| A · Inventory | Preserved clean baseline 0c73049 on the existing stabilization branch. Used a separate checkout, ports, local Supabase database and randomly generated fictional credentials. | BASELINE_ASSESSMENT.md and BASELINE_TEST_RESULTS.md |
| B · Security | Removed viewer write grants from effective authority while preserving legacy profile rows. Added operator-controlled privileged MFA, caller-scoped API denial and bootstrap enrollment. Validated public build settings and account inputs. | R01, R02, R09, R13. SQL tests, live Auth and build checks. |
| C · Integrity | Replaced two task write paths with one locked, expected-version RPC. Added visibility checks on new task-event associations, finite date and subscription-key constraints. Required a returned row on settings save. | R03, R04, R08. Migration chain, stale write, unchanged data, direct grants, reminder reconciliation. |
| D · Functional reliability | Rejected nonexistent local clock times. Displayed task creator, assignment and status. Kept changes and reminder triggers in the same PostgreSQL transaction. | R03, R12, R13. Domain and browser task tests. |
| E · Clients | Invalid token expiry now clears visible offline data. Snapshot age is checked on resume. Widget invalidation differentiates backend failures from revoked credentials. Its response clears only the matching pairing. | R05, R06. Browser fallback, DOM test, API revocation, Android debug and JVM checks. |
| F · Usability and performance | Mapped common SQL errors to user-facing messages, added render fallback, avoided unused history requests and introduced 50-row history pages. | R07, R13. Permission message regression, browser paging, typecheck and lint. |
| G · Verification | Corrected stale offline test copy and post-logout redirect timing. Exercised clean installation, local migration, browser sessions, APK assembly, containers and restore. | R10, R11 and FINAL_TEST_RESULTS.md |
| H · Handoff | Recorded the effective permission matrix, operator rollout steps, deployment limitations and fifteen future-design proposals. | MIGRATION_NOTES.md, REMAINING_ISSUES.md, FUTURE_REDESIGN_PROPOSAL.md |
