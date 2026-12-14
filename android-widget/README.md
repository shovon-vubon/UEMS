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
3. For launchers without a pin prompt, touch and hold the home screen, choose Widgets and add 11 Inf Div HQ. Use the arrows to browse months and tap the month heading to return to the current month. Touch and hold the widget and drag its resize handles. Compact sizes mark days with events. Larger sizes show branch-colored event titles. Tap a day to open its agenda or an event to open its details. The browser may ask for its own organizational sign-in.
4. Use Revoke widget in web Settings to invalidate the code. Disconnect in the companion to clear local pairing and refresh the launcher. Re-pair after expiry.

Android controls update scheduling. The receiver requests periodic updates at thirty-minute intervals. Contents rendered by a launcher can remain visible until the next update. Place widgets only on approved personal devices. Physical launcher behavior is part of device acceptance.
