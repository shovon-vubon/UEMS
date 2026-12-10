# Migration verification

A full V1.1 custom-format dump from a dedicated fictional Supabase project was restored into a sibling PostgreSQL database. All ten V2 migrations were applied there in filename order using psql with ON_ERROR_STOP and one transaction per file. The same migrations were exercised by the isolated PGlite policy suite. Supabase CLI also exercised the application fixture upgrade.

| Comparison on the preserved V1.1 fixture | Before | After | Check |
|---|---:|---:|---|
| Events | 29 | 29 | Same ordered signature over ID, tenant, creator, branch, starts, ends, status and version |
| Tasks | 5 | 5 | Same ordered signature over ID, tenant, creator, assignee, due time, status and version |
| Notification jobs | 129 | 129 | Same ordered signature over ID, due time, state and deduplication key |
| Audit rows | 72 | 72 | No synthetic event writes during backfill |
| Visible profile/event pairs | 187 | 187 | Same ordered signature over pairs; SQL migration also compared old and new predicates per pair |
| Auth identities and membership baselines | 9 identities | 9 organization memberships | Recovered database counts |
| Event and task history baselines | No revision tables | 29 event / 5 task | Existing versions preserved, no inferred earlier history |

The SQL regression fixtures additionally exercise a selected-user recipient, unrelated participant, changed visibility, expired and revoked branch assignment, private task, foreign organization, reviewer separation, lifecycle conflict and series exceptions. A second full dump and restore of the upgraded database succeeded. This is a same-cluster logical rehearsal using existing roles. Record ownership and visibility were examined using synthetic fixtures only.
