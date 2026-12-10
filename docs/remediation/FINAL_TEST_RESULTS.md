# Final verification · 10 December 2026

| Verification | Baseline | Final |
|---|---|---|
| Node 24 / npm ci | Clean archive passed; in-place native unlink failed | Reinstalled the unchanged lockfile in the isolated corrected checkout. 260 packages installed; npm reported zero known vulnerabilities and an ESLint 9 deprecation warning. |
| npm run typecheck / npm run lint | Both passed | Both passed |
| npm test | 20 passed | 28 passed, 0 failed, 0 skipped across six files |
| npm run e2e | 9 passed, 3 failed, 3 skipped | 13 passed, 0 failed, 4 skipped. The four desktop-only integration scenarios intentionally skip mobile duplication. Tablet and mobile layout tests ran. |
| npm run build | Passed | Passed. Main JS 349.53 kB, 113.63 kB gzip. No bundle-size reduction claimed. |
| gradlew.bat :app:testDebugUnitTest :app:assembleDebug | Passed with local SDK | All 41 Gradle tasks executed with --rerun-tasks. Two JVM tests passed; debug APK assembled. |
| Docker Compose | Three baseline images built from the unchanged archive | Config validated; all three final images built. API and worker started. HTTP health returned 200, worker --once exited successfully and Caddy configuration validated. Inside the web container, HTTPS /agenda and the proxied /api/health both succeeded. The disposable services were then stopped. |
| PostgreSQL | Whole baseline chain ran under PGlite and a fresh local Supabase stack | Both migrations exercised under PGlite and local PostgreSQL. Verified effective grants, two-session conflict and query plan. |
| Backup | No baseline restoration run | Full custom-format pg_dump restored with pg_restore --exit-on-error into a separate database created from template0. Final restore contained 8 fictional organizations, 20 Auth identities, 11 tasks and all three named input constraints. |
| Secret exposure check | Git archive omitted .env | Exact-value scan for four private environment values across 16 build files returned zero matches. Git history inspection found no tracked .env. |

The 43 counted passing tests are 28 Vitest, 13 Playwright and 2 Android JVM tests. Build, database restore, grant inspection, performance and two-session checks are additional verification, outside that count.

New regression coverage includes task conflict and rollback, direct task update privileges, tenant MFA before enrollment, viewer grant validation, finite deadlines, hidden event links, offline invalid expiry, public build configuration, permission feedback and nonexistent DST wall time. Live Auth coverage exercises incorrect login, required enrollment and AAL2, data access after deactivation and denied subsequent login. The paginated inbox test traverses 55 fictional receipts in both directions.

During remediation one build rejected Vite’s synthesized development-mode variable. Validation was narrowed to the known internal mode values, and the final build passed. One intermediate browser run had an administrator sign-in failure late in the suite; the offline-navigation test now uses a viewer because it requires no administrator privileges. A sandboxed esbuild invocation could not read the parent directory. The same supported commands ran successfully with authorized local-tool access. Previous failures are retained in the baseline and this record.

No physical-device, public TLS, production cutover, multi-replica load or off-host restore was performed. See REMAINING_ISSUES.md.
