# Rollback and recovery

If an ordered migration fails, keep writes quiesced, preserve its sanitized error and diagnose the failed transaction. Do not drop earlier tables or regenerate user IDs. Detached restore databases used in development are independent of the active workspace.

Before V2 writes, restore the pre-upgrade database into a new compatible Supabase instance, retain Auth signing/VAPID configuration separately, verify the baseline signatures and switch back to matching V1.1 clients. Once V2-only records, assignments, private tasks or lifecycle states exist, a downgrade cannot preserve their meaning in V1.1. Prefer a forward fix. For disaster recovery, preserve the V2 snapshot and reconcile post-backup changes under explicit authorization.

The local rehearsal used pg_dump -Fc, createdb -T template0 and pg_restore --exit-on-error into separate databases. It restored nine Auth identities, nine membership baselines and all 34 initial event/task revision rows. Before restoring real service, validate RLS and MFA, review pending jobs with outbound sending paused, verify device pairing and take a fresh backup. Cluster roles, external provider secrets, encrypted off-host retrieval, production TLS and recovery time objectives require separate operator testing.
