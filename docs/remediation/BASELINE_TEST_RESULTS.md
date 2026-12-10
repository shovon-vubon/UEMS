# Baseline verification · 10 December 2026

Clean branch improvement/uems-stabilization, commit 0c73049. Node 24.16.0, npm 11.13.0, Supabase CLI 2.116.0. The working installation held a Windows native module open. Two in-place npm ci attempts failed at unlink. A Git archive of HEAD in a separate temporary directory installed from the same lockfile with npm ci (260 packages, npm audit reported zero vulnerabilities). Missing working-tree dependencies were subsequently restored from that install.

| Command | Baseline result |
|---|---|
| npm run typecheck / npm run lint | Both passed |
| npm test | 20 passed across four files, including chronological migrations in PGlite |
| npm run build | Passed. Main JS 347.51 kB, 112.81 kB gzip, without a project environment |
| npm run e2e | First invocation stopped before collection because private .env was absent from the archive. Generated fresh keys and provisioned a separate Supabase project and ports. 9 passed, 3 failed, 3 skipped. Both offline-heading assertions expected the old product name. Mobile post-logout navigation raced the redirect. Three provider/policy cases deliberately skipped their mobile duplicate. |
| supabase start / node scripts/local-env.mjs / npm run provision -- --demo | Dedicated local stack and fictional users initialized successfully |
| gradlew.bat :app:testDebugUnitTest :app:assembleDebug | Passed with ANDROID_HOME pointing to the installed SDK. Earlier direct Gradle path was missing and unconfigured wrapper invocation could not locate the SDK. |
| Docker | Docker daemon and Compose available. After initial investigation, the unchanged HEAD archive was independently rebuilt with Docker Compose. All three baseline images built. Final images were built separately. |

Verification checkout used API port 5674, Vite port 5673 and Supabase API port 56321 to avoid the pre-existing application. Only fixture-local URLs, ports and startup arguments changed for this run. No private deployment files were imported.
