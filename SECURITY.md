# Security

The application uses Supabase Auth, active-profile checks, tenant-scoped RLS and authenticated, version-checked writes. The account service resolves usernames and handles privileged account creation and credential reset. Browser code receives the public project key. Server-side audit records exclude passwords, tokens and event descriptions. The frontend renders text through React, quotes exported CSV cells and prefixes formula-like values.

## Before sensitive deployment

- Commission an independent security assessment and obtain organizational authorization. Review Auth settings and every database grant after upgrading Supabase.
- Disable public signup. Restrict administrative endpoints, secrets, backend network access and database operator accounts. Rotate exposed credentials. Enforce HTTPS and test the deployed CSP. Use individual accounts and test MFA recovery.
- Set retention, offline lifetime and browser session policy. The optional offline agenda reveals previously approved titles until expiry on a disconnected device. Disable caching for shared devices. A device with local administrative access can inspect its browser storage.
- Protect backups, test restoration and monitor unusual sign-in activity and reminder failures. For multiple API replicas use shared external rate limiting. The built-in limiter is per process.
- Push subscriptions are restricted to supported browser service domains. Payloads contain an opaque notification ID. Review approved push endpoints for any additional browser platform. Lock-screen previews remain generic.
- Database operators and service-role holders can alter audit records. For stronger tamper evidence, forward records to independently administered append-only storage.
- Scope tests use fictional tenants. Repeat them on staging with actual provider settings, network policy and browser hardware before production.

Report suspected vulnerabilities privately to your organization's UEMS administrator or security contact. Include affected versions and a sanitized description. Exclude passwords, active tokens, real schedules and personal information.

## Session and ingress controls

Protected reads require an Auth session owned by the token subject. Database functions also enforce organization activity, revocation and MFA assurance. Offline previews are bounded by both the local session and the configured expiry. Keep UEMS_TRUST_GATEWAY disabled on directly accessible APIs. In Compose, Caddy replaces the client-address header and the account service has no published port.
