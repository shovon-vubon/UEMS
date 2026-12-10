# UEMS Version 2.0 engineering report

UEMS V2 implements separate staff and administrator workspaces backed by the existing React, Node and Supabase services. PostgreSQL now enforces scoped permissions, explicit event relationships and versioned administrative transactions. Ten ordered migrations upgraded a populated V1.1 fixture and preserved every measured visibility decision. Verification used a dedicated local database. The existing application database still requires a coordinated upgrade.

## Baseline and architecture

V1.1 at `863b5b1` passed its baseline checks. It stored several event relationships in arrays, coupled supplemental rights across branches and lacked recoverable business revisions. The design retains the existing deployment units and moves responsibility for collaborative updates, tenancy and lifecycle transitions into database transactions. The password and account API retains privileged Auth operations. The worker continues scheduled delivery. [Baseline review](V1_1_BASELINE_REVIEW.md) · [Architecture decisions](architecture/DESIGN.md) · [Implemented architecture](SYSTEM_ARCHITECTURE.md)

| Domain | V1.1 behavior | V2 implementation |
|---|---|---|
| Authorization | Compatibility role and supplemental rights | Permission catalog, organization and branch assignments, validity periods, revocation and effective-right inspection |
| Event relationships | Audience and participants carried in arrays | Tenant-bound relationships, explicit responsibility and compatibility projection |
| Event state | A shared status represented several concerns | Independent publication, scheduling and outcome fields |
| Repeating appointments | Finite daily and weekly groups | Anchored occurrences, bounded calendar rules and version-checked edits of one, future or all occurrences |
| Administrative records | No general review workflow | Owned, categorized records with an independent reviewer, version history, publication, archive and restoration |
| Audit and recovery | Audit metadata | Protected metadata plus separately authorized event, task and record revisions |

Effective access combines valid grants in the applicable scope. Reads still require the relevant tenant and record visibility. Privileged writes validate the actor and expected version in PostgreSQL. Browser navigation uses the same capability vocabulary. [Permission matrix](PERMISSION_MATRIX.md) · [Authorization design](AUTHORIZATION_DESIGN.md) · [Schema and relationships](DATABASE_DESIGN.md) · [Data dictionary](DATA_DICTIONARY.md)

## User workflows and module boundaries

Staff retain calendar and agenda views, tasks, reminders and offline support. They can specify an event's lifecycle and edit recurring appointments across an explicit scope. Administrators enter a separate workspace for authorized management, role inspection and record review. A revoked auditor lost access while that workspace was open. Record history and restoration follow the current record's access rules. [Module architecture](MODULE_ARCHITECTURE.md) · [Record lifecycle](RECORD_LIFECYCLE.md) · [Threat model](SECURITY_THREAT_MODEL.md)

## Upgrade and verification evidence

The fixture preserved 29 event signatures, five task signatures, 129 reminder jobs, 72 audit rows and all 187 authorized profile/event pairs. A logical restore recovered nine Auth users, nine normalized organization memberships and baseline revisions for all 29 events and five tasks. Historical lifecycle transitions and legacy recurrence rules that the source never recorded remain unknown. [Migration verification](MIGRATION_VERIFICATION.md)

All automated suites finished with zero failures. There were 36 passing Vitest cases, 15 passing Playwright cases, six Playwright skips and two passing Android JVM tests. The debug APK and all three service images built. Local HTTPS, API restart and worker lease recovery checks passed. The calendar query returned the same 740 rows in 264.423 ms on V1.1 and 12.004 ms on the restored V2 fixture. These single-host samples establish local behavior. [Commands and test results](TEST_RESULTS.md) · [Performance results](PERFORMANCE_RESULTS.md)

## Release gates and next version

The main open implementation risk is partial completion across Supabase Auth and SQL during account administration. Other limits include bounded recurrence, a single designated reviewer, one active primary organization per profile and device-dependent refresh. Offline revocation takes effect subject to local expiry. The environment supported a same-cluster logical restore. Off-host recovery, real-device notification and widget behavior, managed MFA recovery and independent security acceptance remain open. [Issue register](ISSUE_REGISTER.md) · [Known limitations](KNOWN_LIMITATIONS.md)

Before cutover, rehearse the upgrade against a representative backup, compare visibility and business rows, verify independent recovery and deploy compatible database, API, worker and browser versions together. Preserve the backup and follow the documented recovery procedure if verification fails. The isolated review stack was stopped with backup preservation after testing. [Migration plan](MIGRATION_PLAN.md) · [Rollback and recovery](ROLLBACK_AND_RECOVERY.md)

V2.1 should prioritize retry-safe identity recovery. Further extensions include typed administrative registers, report templates, approved document storage, structured import and broader calendar interchange. Each requires its own access rules and acceptance tests. [V2.1 expansion plan](V2_1_FEATURE_EXPANSION_PLAN.md)
