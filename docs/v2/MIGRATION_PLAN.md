# Migration plan

The V1.1 baseline ends at 202612100003. Take a restorable database/Auth backup and preserve operator configuration before upgrading. Keep source, private configuration and backup artifacts separate. Review organization policy, MFA recovery, service-key isolation and historical-record retention with the deployment owner.

| Order | Expansion / cutover |
|---|---|
| 004 | Define permission catalog and additional roles, branch membership periods and revocable assignments. Preserve existing profile and membership IDs. |
| 005 | Backfill event audience and participant junctions. Abort on visible-pair discrepancy. Introduce responsibility delegation and legacy state projections without updating every event or rescheduling reminders. |
| 006 | Add categories, versioned records and protected history; establish one observed event/task history row at its actual current version. Extend the service retention job. |
| 007 | Group historical series by tenant and existing series ID. Preserve every occurrence ID and use its observed start as initial anchor. Mark legacy rules unknown. New series store explicit rules. |
| 008 | Project tenant membership, designation, primary and supplemental rights, and add version checks to management writes. |
| 009 | Backfill the independent lifecycle tuple. Add explicit transition and historical draft restoration RPCs. |
| 010 | Remove authenticated unversioned management writes, switch organization activation to a versioned API and add personal tasks. Old UI management writes now require a client refresh. |
| 011 | Route capability decisions and administrator permission review through one subject/scope evaluator. |
| 012 | Evaluate the live session principal once per event/task read statement. Each row still runs its visibility predicate. |
| 013 | Restrict reviewer choices, validate recurrence rule metadata, preserve retention configuration and pin application definer search paths. |

For staging, run supabase migration list --local, then supabase migration up --local in the disposable project. Capture [parity signatures](architecture/migration_parity.sql) before and after. Run the complete suites and smoke-test the matching client, account service and worker. Compare row counts, authorized visibility, queue identities, calendar dates and revision baselines. Keep user data out of logs.

Production cutover is a separate operator action. Quiesce writes, stop the worker, take an encrypted backup, apply ordered migrations transactionally and deploy matching assets before resuming writes. Verify PostgREST sees the new RPCs. Test privileged MFA, protected read, version conflict, date filter, one controlled reminder and device agenda. Monitor queue lag, authorization errors and stale client requests. Relationship arrays remain a compatibility input; remove them only after all callers migrate, parity is rechecked and irreversible cleanup receives explicit approval.
