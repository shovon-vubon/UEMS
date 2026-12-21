# Deployment and recovery

## Local

Install Node 24, npm, Docker with Linux containers and the Supabase CLI. Start Docker. From the project directory:

```sh
npm ci
supabase start
supabase migration up --local
node scripts/local-env.mjs
npm run provision -- --demo
npm run dev
```

The local environment generator writes a new private .env and refuses to overwrite one. Skip generation and provisioning when reopening an existing workspace. Open http://127.0.0.1:5173. The development command starts Vite, the account API on loopback port 4174, and the persistent reminder worker. Set the CLI's local bind interface to loopback or isolate the development machine. Protect the operator environment file with OS access controls.

## Hosted PostgreSQL, Auth and Realtime

Create a dedicated Supabase project, disable public signups, enable password auth and TOTP, configure a 12-character or stronger password policy, set the application site URL and restrict redirect origins. Configure Auth throttling, refresh token rotation, session lifetime and MFA recovery for your organization. Ensure the supabase_realtime publication exists. Use separate staging and production projects.

```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

For self-hosting, deploy the supported Supabase distribution on your private network with persistent PostgreSQL storage, Auth, PostgREST, Realtime and an HTTPS API gateway. Apply the same ordered migrations with the provider migration tooling. Keep privileged endpoints on private routes. The browser must be able to resolve the public HTTPS Supabase name and connect to its WebSocket endpoint. SUPABASE_INTERNAL_URL can specify a distinct private service origin for the account API and worker.

## Application containers

Copy .env.example to a private deployment environment. Set the public Supabase URL, anonymous key and VAPID public key. Set the service role key and VAPID private key only on the services that need them. Generate the VAPID pair with the web-push package on a private operator machine and save it to a secret store. Set VAPID_SUBJECT to a monitored mailto or HTTPS contact. Set NODE_ENV=production. Provision an organization with ORG_NAME, ADMIN_USERNAME and a private ADMIN_PASSWORD using npm run provision. Remove bootstrap credentials from the runtime environment afterward.

Set UEMS_DOMAIN to the application hostname and REALTIME_ORIGIN to the wss:// origin of your Supabase gateway. Point DNS at the application host and allow inbound TCP 80 and 443 for Caddy certificate issuance. A private deployment can use organization-managed certificates and trust roots in Caddy. Build-time VITE_ settings must match the target environment.

```sh
docker compose config --quiet
docker compose up -d --build
docker compose ps
```

The web service terminates HTTPS, serves the SPA and proxies /api to the internal account service. The worker runs separately from browsers and restarts after process failure. WORKER_INTERVAL_MS sets polling frequency. All delivery jobs remain in PostgreSQL when the worker stops. Monitor overdue queued jobs, failed push attempts, API error rates, database storage, Auth throttling and Realtime connection errors. Monitor clock synchronization and TLS expiry.

## Backup and recovery

Enable managed database backups or use PostgreSQL's native physical backups and WAL archiving. For logical backups, capture the application schema, data, Auth records and roles using a database operator account. Encrypt backups and store them off-host. Back up the deployment manifest, Auth signing configuration, VAPID key pair and domain configuration separately. Test restoring to an isolated project with outbound push disabled.

Before recovery, stop the application API and reminder worker. Restore roles, schema, Auth records and application data to a compatible PostgreSQL/Supabase version. Apply outstanding migrations. Verify referential integrity, role isolation, account login and the queue. Review stale reminders before restoring worker traffic. Test a new reminder on a controlled device and record recovery time. Use the same VAPID keys to preserve existing subscriptions.

## Migration and cutover order

For event retention, apply `202612210001_event_retention.sql` before publishing the matching client. Pause retention and take a restorable backup first. Review affected organizations with a 365-day cancellation policy. Their policy changes to 90 days, so the next cleanup may immediately purge earlier cancellations. The migration itself deletes no events. Verify the aggregate counts and visibility signatures in the fictional fixture. Expect one organization update audit row per changed policy.

Check that the daily job calls `public.clean_retained_data()`. Use a fictional organization to verify an unapproved past event survives and an approved exported occurrence is removed on the next run. Keep the worker's service role private. Resume scheduled retention only after checking the cancellation policies and archive access.

Apply all migrations and confirm PostgREST resolves the new authenticated inbox RPCs before deploying the matching frontend and worker. Smoke-test a protected read and a controlled reminder. Keep the account service private behind Caddy. Shared rate limiting is required for multiple API replicas. See [the readiness review](READINESS_REVIEW.md) for device and recovery gates.
