# 11 Inf Div HQ for Android

This Kotlin companion provides a Jetpack Glance home-screen widget. It calls the same organization's HTTPS account service. Settings generates a read-only pairing code with a seven-day lifetime. PostgreSQL stores its SHA-256 fingerprint. The Android app encrypts the code with an Android Keystore AES-GCM key. The backend rechecks active organization, account and event audience for every fetch.

## Build and test

Use JDK 17 or 21 and Android SDK platform 35. Set ANDROID_HOME or configure sdk.dir in a private local.properties file. From this directory:

```powershell
.\gradlew.bat :app:testDebugUnitTest :app:assembleDebug
```

The release review ran debug and release lint, JVM tests and APK assembly. The widget excludes its pairing preferences from Android cloud backup and device transfer. See [the readiness report](../docs/READINESS_REVIEW.md) for the device acceptance checks.

The debug APK is app/build/outputs/apk/debug/app-debug.apk. For a managed rollout create an organization-signed release build through your normal Android signing process.

## Pair a device

1. Install the companion on Android 8 or later using your organization's device management or a test-device installation.
2. On that Android device, sign in to the web workspace, open Settings and use **Download widget companion** for the first installation, then tap **Add calendar widget**. Confirm placement in the launcher. If an agenda is already connected, the companion asks before replacing its connection.
3. Choose Widgets and add 11 Inf Div HQ. Resize with the launcher handles. Scroll Today and Tomorrow, tap an event for details, or tap + for the calendar. See the [2.2 guide](../docs/V2.2_WIDGET_GUIDE.md).
4. Use Revoke widget in web Settings to invalidate the code. Disconnect in the companion to clear local pairing and refresh the launcher. Re-pair after expiry.

Android controls update scheduling. The receiver requests periodic updates at thirty-minute intervals. Contents rendered by a launcher can remain visible until the next update. Place widgets only on approved personal devices. Physical launcher behavior is part of device acceptance.

## Automatic updates (2.2.1)

The production build requires Firebase client resources for org.uems.agenda in app/src/main/res/values/firebase.xml (ignored by Git). Generate google_app_id, google_api_key, project_id and gcm_defaultSenderId from the registered Android client configuration. Never include sender credentials in the APK. Without Firebase resources, development builds still support periodic refresh.

Deploy the widget-refresh Supabase function with JWT verification enabled. Supply UEMS_WIDGET_SENDER as a base64-encoded service account JSON secret with only cloudmessaging.messages.create. The migration leaves dispatch disabled until internal.widget_sender contains the project function URL ending in /widget-refresh/send. The database uses pg_net and the uems_anon Vault entry. Use separate projects for demos.

On upgrade, pairing, token rotation and periodic refresh, the companion registers its current FCM address using the existing pairing code. Re-pairing invalidates the prior address. Active eligible users receive a silent refresh signal after a committed event change. No event details are sent through Firebase. Duplicate changes within one transaction issue one wake per device. Android can delay delivery. Failed sends fall back to the next periodic refresh. Expired pairings must be renewed.

Device check: update the existing installation, open the companion, and confirm pairing. From another account add a visible event for today, edit it, then delete it. Check the home screen after each operation without tapping refresh. Repeat with a restricted event to confirm it stays hidden. Check offline recovery and battery saver separately.
