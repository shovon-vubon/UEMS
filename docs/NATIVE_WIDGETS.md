# Native companion deployment

The Android companion source, build commands and pairing instructions are in [android-widget](../android-widget/README.md). Its debug APK and JVM tests were built locally.

The PWA launches /agenda from its home-screen icon. A native widget requires a separate platform target. Collect device-level acceptance separately from PWA results.

For Android, use an organization HTTPS URL and the same ordinary user session and RLS policies as the web app. Keep user tokens in Android Keystore-protected storage. A Glance widget should fetch a narrow time window, suppress expired or revoked session data, show the next few authorized entries and offer manual refresh. Periodic widget refresh is subject to Android scheduling restrictions. Test logout, airplane mode, account deactivation, tap-through, reboot, font scaling and multiple launcher sizes on a physical device.

For iOS, build a SwiftUI WidgetKit extension and a small host app. Authenticate through Supabase, store session secrets in a shared Keychain access group, and place only time-limited, authorized preview data in an App Group container. Use a TimelineProvider to supply snapshots and timeline entries. Deep-link taps into the web event view. On logout, clear the shared container, remove the Keychain entry and reload timelines. Sensitive previews should use privacy redaction on locked devices. Signing, entitlement configuration, TestFlight and device testing require an Apple development environment.

Current build evidence and remaining device acceptance requirements are tracked in [the readiness review](READINESS_REVIEW.md).
