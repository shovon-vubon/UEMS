# Unified Event Management System

UEMS is a shared organizational calendar backed by PostgreSQL and Supabase Auth. It supports individual usernames, colour-coded branches, audience restrictions, five calendar views, task deadlines, Web Push reminders, acknowledgements, reports and audit history. The browser opens at an agenda. A separate worker processes reminders while users are signed out.

## Independent installations

See [the 5 Sig Bn deployment guide](docs/ORGANIZATION_DEPLOYMENT.md) for an isolated website, PWA and Android widget. Run `npm run organization -- preview 5-sig-bn` to produce a disconnected local preview. Standard builds retain the original organization's configuration.

## Start locally

Use Node 24, npm, Docker Desktop or Engine with Linux containers, and the Supabase CLI. From this directory:

```sh
npm ci
supabase start
supabase migration up --local
node scripts/local-env.mjs
npm run provision -- --demo
npm run dev
```

Open http://127.0.0.1:5173. Use ADMIN_USERNAME and ADMIN_PASSWORD from the generated private .env. Existing installations only need Docker, Supabase and npm run dev. The fictional editor accounts are editor.1 and editor.2, the member is member.3 and the viewer is viewer.4. They use the private DEMO_PASSWORD. Demo seeding requires a loopback Supabase URL and development mode. For an empty production organization use npm run provision without the demo argument.

The local generator creates a random password, project connection settings and a VAPID key pair. For manual configuration, copy .env.example to .env. VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY and VITE_VAPID_PUBLIC_KEY are public browser values. SUPABASE_SERVICE_ROLE_KEY and VAPID_PRIVATE_KEY are server-only. VAPID_SUBJECT identifies the push operator. ADMIN_USERNAME, ADMIN_PASSWORD and ORG_NAME are provisioning inputs. Never use a VITE_ prefix on secrets.

## Development and verification

```sh
npm run typecheck
npm run lint
npm test
npx playwright install chromium
npm run e2e
npm run build
```

Vitest runs calendar utility and PostgreSQL policy tests. The SQL suite applies the production migrations inside isolated PGlite databases with a test Auth schema. Playwright uses the local Supabase stack, a provisioned fictional workspace and a dedicated browser context for each user. Browser tests add uniquely named fictional accounts, branches, tasks and events. Use a disposable development project. The build produces dist/. Run the API and worker with the frontend in deployment.

## Repository

```text
src/                  React shell, account gate, calendar, events, tasks, administration, reports and offline data
public/               PWA manifest, original icons, service worker and offline agenda
scripts/              Account API, worker, provisioning, local environment, icon generation and dev launcher
supabase/config.toml  Local Auth, database, API and Realtime configuration
supabase/migrations/  Ordered schema, access policies, queue, retention and account functions
tests/                Unit and database policy tests
tests/e2e/            Desktop, tablet and mobile Playwright tests
docs/                 Architecture, deployment, administration and user guides
Dockerfile            Build, API/worker and static web image stages
docker-compose.yml    HTTPS web, internal API and scheduled worker services
Caddyfile             HTTPS gateway and SPA routing
AGENTS.md             Engineering conventions
IMPLEMENTATION_PLAN.md Progress and verification status
SECURITY.md           Threat boundaries, hardening and responsible reporting
```

## Troubleshooting

If the database connection is refused, start Docker, run supabase start and check supabase migration up --local. A login failure can indicate an inactive profile, incorrect environment or account password. Rebuild the frontend after changing public project settings. If the calendar stops updating, check Realtime publication and reconnect. For missing reminders inspect the acknowledgement report, worker logs, scheduled UTC time, event status and device notification permissions. Real-device installation and push procedures are in docs/USER_GUIDE.md and docs/ADMIN_GUIDE.md.

See [deployment](docs/DEPLOYMENT.md), [architecture](docs/ARCHITECTURE.md), [administration](docs/ADMIN_GUIDE.md), [user guide](docs/USER_GUIDE.md) and [security](SECURITY.md).

The complete source inventory is in [PROJECT_STRUCTURE.md](docs/PROJECT_STRUCTURE.md). Android build and pairing instructions are in [the companion guide](android-widget/README.md). Live test scope and outstanding device checks are in [VERIFICATION.md](docs/VERIFICATION.md).

The [release readiness review](docs/READINESS_REVIEW.md) maps the supplied specification to findings, fixes, test evidence and remaining production gates.

## Phase I stabilization

The [engineering report](docs/remediation/FINAL_ENGINEERING_REPORT.md) records task concurrency, privileged MFA rollout, viewer permissions, browser and widget corrections, and verification. Apply both [ordered migrations and rollout steps](docs/remediation/MIGRATION_NOTES.md) before starting the revised application against an existing database.

## Version 2.0

Staff use Calendar, Tasks, Notifications and Settings. Accounts with management or records permissions can open Administration and return to the calendar in the same session. Version 2.0 adds scoped roles, private tasks, recurrence series, lifecycle management, record reviews and protected revisions. Existing installations require the matching ordered migrations before the revised management clients can write.

See the [V2 engineering report](docs/v2/FINAL_ENGINEERING_REPORT.md), [permission matrix](docs/v2/authorization/PERMISSION_MATRIX.md) and [upgrade procedure](docs/v2/MIGRATION_PLAN.md).
