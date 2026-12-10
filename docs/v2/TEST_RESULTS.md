# Test results

Verification used Node 24.16.0, npm 11.13.0, the committed dependency lockfile and an isolated local Supabase project with fictional accounts. Baseline results correspond to commit `863b5b1`.

| Check | V1.1 | V2 |
|---|---|---|
| Clean npm installation | Passed | Passed |
| TypeScript, ESLint and production build | Passed | Passed |
| Vitest | 28 passed | 36 passed |
| Playwright | 13 passed, 4 skipped | 15 passed, 6 skipped |
| Android JVM and debug APK | — | 2 JVM tests passed, debug assembly passed |

The final V2 run recorded 53 passing tests across the three suites and zero failures. The six Playwright skips are project-specific duplicate scenarios. Hardware testing remains open. The final clean dependency installation reported zero audit findings.

```text
npm ci
npm run typecheck
npm run lint
npm test
npm run e2e
npm run build
gradle :app:testDebugUnitTest :app:assembleDebug --rerun-tasks
docker compose -p uems-v2-review config --quiet
docker compose -p uems-v2-review build
```

Database and browser cases exercise tenant and private visibility, scoped grants and revocation, record review and revision restoration, lifecycle transitions, recurrence bounds and stale edits. A connected auditor lost access after revocation. The browser also created a monthly series and edited it through the agenda. [Database tests](../../tests/database.test.js) · [Administration scenario](../../tests/e2e/v2.spec.ts) · [Calendar scenario](../../tests/e2e/v2-calendar.spec.ts)

The three Compose images built. The local HTTPS administrator route and API health check responded, including an API health check after restart. The worker reclaimed an expired fictional delivery lease, persisted its second attempt and released the lease with an in-app-only outcome. The fixture had no subscribed push device. A scan of 20 built files found zero occurrences of the four private environment values checked.

The populated upgrade and same-cluster logical restore passed their parity checks. Production deployment, off-host recovery and physical device acceptance require separate evidence. [Migration verification](MIGRATION_VERIFICATION.md) · [Known limitations](KNOWN_LIMITATIONS.md)
