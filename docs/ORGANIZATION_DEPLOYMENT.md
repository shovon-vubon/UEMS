# Deploy 5 Sig Bn independently

The owner manages both providers. Use one private UEMS codebase, a dedicated Firebase project and a dedicated Supabase project. Use named accounts with MFA. Keep existing organization data, signing keys, credentials, backups, scheduled jobs, and delivery keys separate. Do not import the existing production database.

**5 Sig Bn is already provisioned.** Open [the live calendar](https://uems-5-sig-bn.web.app/calendar) and follow the [administrator handover](5_SIG_BN_HANDOVER.md). Skip project creation, initial provisioning and job installation when updating an existing deployment.

## Preview without a cloud connection

Use Node 24, npm ci, and Playwright Chromium. Run these commands from the repository root.

```sh
npm run organization -- preview 5-sig-bn
node scripts/check-organization.mjs 5-sig-bn preview-REPLACE
```

Use the preview folder name printed by the first command. Each run creates a fresh directory under `.uems-releases/5-sig-bn`. The preview has disabled credentials, a neutral calendar icon and no hosted backend. The widget uses a separate application ID and an unconfigured host. The preview APK is for build verification only. The existing npm run build command still builds the original site.

## Information needed to connect the new workspace

- Choose the Google account for Firebase and the Supabase organization that you control. They can be different accounts. Agree on project names, database region, cost ceiling, any organization restrictions on cloud data, and the administrator's username.
- Create new empty projects. Record the Firebase project ID and Supabase project ref. The Firebase default hosting address will be https://PROJECT.web.app. Register Android package `org.uems.agenda.sig5` in that Firebase project. Enable Cloud Messaging. Use an organization-specific Android upload/signing key kept outside the repository.
- The public profile at `deployments/5-sig-bn.json` selects the supplied crest at `deployments/5-sig-bn.png`, dark blue primary color and developer credit. The packager uses this crest for the site, PWA icons, reports and Android launcher. Profiles without a crest get a calendar icon.
- Store Firebase's Android client configuration in `.uems-private/5-sig-bn/google-services.json`. Use `.uems-private/5-sig-bn/target.json` for these four public client values. The hosted API currently requires the public legacy anon JWT associated with the new project. A secret or service role key cannot be used here.

```json
{
  "firebaseProject": "REPLACE",
  "supabaseRef": "REPLACE",
  "anonKey": "REPLACE",
  "vapidPublic": "REPLACE"
}
```

Use separate secure storage outside this workspace for any privileged values. Do not send keys, passwords or account tokens in chat. Firebase Android client settings can be extracted from an APK. Restrict keys to the intended app and services.

## Prepare the independent backend

1. Use a clean checkout of the 3.0 branch for this organization. Confirm the Supabase CLI identity and target before any changes. Enable the required Postgres features for Realtime, Vault, pg_cron and pg_net. Review `docs/DEPLOYMENT.md`, the V2 migration checklist and the organization's authorization to host the data. Keep signup disabled, use a minimum password length of 12, enable TOTP, configure the correct site URL and recovery policy, and review session limits. The local development config includes local-only URLs and storage settings. Do not push it wholesale to a hosted project.
   For the hosted 5 Sig Bn configuration, keep the global Auth signup switch off and the email/password provider on. Verify the Auth settings endpoint reports both `disable_signup=true` and `external.email=true`. UEMS uses private internal email identifiers for username sign-in. Turning off the email provider blocks existing users. Use the plan's default session settings when custom time limits are unavailable. Run the CLI from the dedicated project's own working directory.
2. Link the dedicated checkout to the **new** project. Check the remote migration list and dry run before applying the ordered SQL files. Never include demo fixtures.

```sh
supabase link --project-ref NEW_REF
supabase migration list --linked
supabase db push --linked --dry-run
supabase db push --linked
```

3. Configure these Supabase function secrets through a protected operator channel. Use fresh values for this installation.

| Setting | Value |
|---|---|
| UEMS_FIREBASE_PROJECT | New Firebase project ID |
| UEMS_ANDROID_PACKAGE | org.uems.agenda.sig5 |
| UEMS_WIDGET_SENDER | Base64 encoded credentials for a dedicated sender authorized only for the new project's FCM delivery |
| WORKER_TOKEN | Newly generated high-entropy value of at least 32 characters |
| VAPID_SUBJECT | Authorized push operator contact |
| VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY | Separate Web Push pair matching the public build setting |

The API and widget refresh functions require project-specific settings. Do not replace the existing production functions without setting their corresponding values first. Verify the JWT gateway remains enabled. Supabase provides its project URL and Auth keys to the functions.

```sh
supabase functions deploy api --project-ref NEW_REF
supabase functions deploy worker --project-ref NEW_REF
supabase functions deploy widget-refresh --project-ref NEW_REF
npm run organization -- build 5-sig-bn
```

4. Verify the selected project is empty. Supply SUPABASE_SERVICE_ROLE_KEY, ADMIN_USERNAME and ADMIN_PASSWORD only to the provisioning process through protected process environment settings. Use the new project's service credentials. The provision command checks that there are zero organizations, then creates the initial super administrator. Clear those process settings afterward. Never use the development .env or the demo seed.

```sh
npm run organization -- provision 5-sig-bn NEW_FIREBASE_PROJECT_ID
```

5. In the new project's Vault, set `uems_anon` and `uems_worker_token` to the matching raw anon JWT and worker token. Confirm scheduled jobs and sender settings are empty. Review the generated `hosted-jobs.sql` inside the release folder, and apply it to the verified new project only. It schedules delivery every minute and retention daily at 20:15 UTC, and configures widget refresh. Inspect job responses and verify a controlled reminder. For the validation-only widget push probe, use the project gateway authorization plus the same protected worker header as the scheduled delivery job. Never include this header in browser code.
6. Build the generated android-widget directory with JDK 17 or 21 and Android SDK 35. On Windows run `gradlew.bat :app:testDebugUnitTest :app:assembleRelease`. Sign, verify and install the release with the new organization's key. Test two installations side by side. The current storage policy and app expect a private bucket named `uems-widget-pilot` and object `uems-widget-2.2.apk` inside the **new** Supabase project. These are compatibility names. Upload only the verified release. Test authorized download and anonymous denial.
7. Check the Firebase CLI identity, project ID and backend, then use the explicit hosting command. It rebuilds in a fresh directory and checks the API health and allowed origin before publishing. It never deploys database migrations or the APK.

```sh
npm run organization -- deploy 5-sig-bn NEW_FIREBASE_PROJECT_ID
```

## Acceptance and recovery

Verify the first admin login, MFA recovery, empty calendar, branches, event audience restrictions, reminder delivery, archive approval, PWA installation, offline behavior and widget pairing with fictional data. Verify revoked devices cannot refresh. Test an encrypted restore with outbound notifications disabled. Before using real records, obtain organizational authorization and review access, logs and independent backups. For rollback, restore the previous version in this organization's Hosting history. A hosting rollback does not revert database or function changes.
