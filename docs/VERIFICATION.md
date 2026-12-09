# Verification scope

The SQL suite applies the repository migrations to PostgreSQL compiled to WebAssembly with a minimal Auth fixture. It exercises normal, disallowed and cross-tenant reads, writes, reminders, stale versions, audit records and queue leases. The worker suite supplies a deterministic push provider to exercise acceptance, terminal errors, retry backoff and duplicate suppression. The browser suite exercises the real local Supabase Auth, API, database and Realtime services.

Browser scenarios run in desktop Chromium and mobile Chromium emulation. A tablet project also exercises the responsive layout. Provider, storage and direct reminder checks run once on desktop. MFA verification uses a freshly created fictional account. Playwright traces are disabled to avoid recording credentials. Use a disposable local database for the browser suite.

Android JVM tests validate accepted HTTPS origins and rejected unsafe forms. The Gradle debug assembly includes the Glance receiver and encrypted pairing store. An emulator or physical device with a reachable HTTPS workspace is needed to verify launcher rendering, pinning, background refresh and tap-through. Real Web Push delivery, iOS installation and operating-system notification handling require device tests. See ADMIN_GUIDE.md.

## Repository review

The current review records the tested revisions, viewport sizes and service-dependent checks in [the readiness report](READINESS_REVIEW.md#verification-evidence).

## Historical baseline before the repository review

- TypeScript and ESLint passed. The production Vite bundle and Docker images for web, API and worker built successfully.
- Vitest passed 17 checks across four files.
- Playwright passed eight scenarios across desktop and mobile projects. Two duplicate provider/storage scenarios were intentionally skipped on mobile. The separate-organization offline test confirmed that a private device cached only an explicitly approved event title and cleared the offline identity after logout.
- Android debug assembly passed and both JVM tests passed. No Android test device or emulator system image was connected.
- A separate Chromium smoke test against the production bundle passed login, agenda loading, service-worker activation and manifest validation. The served assets were checked for the local service-role key, VAPID private key and development passwords.
