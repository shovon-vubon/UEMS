# Working in UEMS

Use Node 24, the npm lockfile, and the Supabase CLI. Start with README.md and IMPLEMENTATION_PLAN.md. Run npm ci, npm run typecheck, npm run lint, npm test, npm run e2e, and npm run build before delivery.

src contains the React client. scripts/api.mjs handles password authentication and administrator-only Auth operations. scripts/worker.mjs owns scheduled delivery. Apply database changes as new ordered files under supabase/migrations. Use RLS for reads and narrowly granted RPCs for privileged transactions. Check expected event versions in PostgreSQL. Keep every tenant relationship constrained by organization.

Use fictional development records. Keep Auth credentials, push keys, session data and exported schedules out of logs and Git. Public build variables must use the VITE_ prefix only for values safe for unauthenticated visitors. Exercise browser workflows against a dedicated local demo database. Review the production checklist before external deployment.

V2 uses tenant-bound role assignments, relational event links and version-checked management RPCs. Review docs/v2/AUTHORIZATION_DESIGN.md and docs/v2/MIGRATION_PLAN.md before changing these boundaries. Keep profile compatibility writes and normalized membership projection in one transaction. Use the dedicated fictional fixture to verify visibility and queue parity when changing calendar relationships.
