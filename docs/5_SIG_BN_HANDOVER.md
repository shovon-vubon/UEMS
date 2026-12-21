# 5 Sig Bn administrator handover

Open [5 Sig Bn Calendar](https://uems-5-sig-bn.web.app/calendar). Confirm the crest, blue theme and **5 Sig Bn** heading before entering credentials.

## First sign-in

1. On the owner's Windows account, open `D:\UEMS-private-5-sig-bn\5-Sig-Bn-First-Login.cmd`. Select **Reveal initial password** privately. The utility only displays the initial password and does not reset the account.
2. Sign in as `admin.5sig`. On shared devices, clear **Keep me signed in**. Close the utility.
3. In **Settings → Change password**, set a unique password of at least 12 characters and store it in your approved password manager. Sign out and back in to confirm. The original password then stops working.
4. Review the organization, timezone and recovery arrangements. Create a second trusted administrator before requiring MFA across privileged accounts. The deployed workspace supports TOTP. Mandatory privileged MFA has not been switched on at handover.

## Set up the organization

- **Administration → Branches → Create branch** adds the actual sections and their colors. Use fictional data for initial testing.
- **Administration → User Management → Create user** creates individual accounts. Assign the minimum necessary role and branch. Share temporary passwords privately and ask each user to change theirs.
- **Administration → Organization → Organization settings** controls timezone, default reminders and retention. The starting timezone is Asia/Dhaka. Past events require export and approval after 12 months. Cancelled events follow the separate automatic 90-day policy.
- **Administration → Organization → Event archive** lists past events. Linked tasks prevent deletion. Verify exports before approving cleanup.

## Install the app and widget

1. On Android, open the site in Chrome, sign in and use the browser's **Install app** or **Add to Home screen** option. On iPhone, use Safari's **Share → Add to Home Screen** for the web app.
2. For reminders, open **Settings**, enable push, accept notification permission and send a test notification. Check the device itself, including lock screen and background behavior.
3. For the separate Android widget, use **Settings → Download widget companion**. Follow your organization's approved installation process. Verify the installer is **5 Sig Bn**, package `org.uems.agenda.sig5`. Return to Settings in the browser and select **Add calendar widget**. Confirm placement. If prompted, choose the 5 Sig Bn widget in the launcher widget picker.
4. Check a fictional event on both calendar and widget. Confirm updates and cancellations refresh correctly. Widget and offline data may remain visible until the next refresh. Keep sensitive information off unmanaged devices.

The initial Android release is version 2.2.1 (build 5). Its signed APK SHA-256 is `452D37C28EC4D6831AB5A65F6E55C791D5F3EB54495F5CD84C990E88D4D56FA2`. Later updates will have a different checksum.

## Ownership and isolation

Firebase Hosting uses project `uems-5-sig-bn`. Supabase uses the independent **UEMS 5 Sig Bn** organization and **UEMS-5-Sig-Bn** Singapore project. They have their own user directory, database, private installer storage, delivery jobs, notification credentials and Android signing identity. The same owner manages the cloud accounts. Keep owner access protected with MFA.

Private workstation material is under `D:\UEMS-private-5-sig-bn`. Do not send, commit or publicly upload that folder. The baseline archive is a point-in-time logical database and Auth backup. Windows-protected credentials depend on the original Windows identity. Arrange secure recovery storage for the signing key, secrets, private objects and future backups, and rehearse a restore before operational use. The first-login utility does not recover changed passwords.

Use the [deployment guide](ORGANIZATION_DEPLOYMENT.md) for updates. The ordinary default web build is for the original site. Always verify the organization profile, Firebase project and Supabase ref before a release.
