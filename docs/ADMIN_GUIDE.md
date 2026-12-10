# Administration

Provision the first administrator with the operator-only npm provisioning command. Choose Branches to create, name, describe, recolour or deactivate a branch. In User Management create an individual username and temporary strong password. Assign an organization role and one or more branches. Manage updates roles, active status, additional rights and memberships. A deactivated profile loses database access even while an old access token exists. Reset password requires a new password. Deliver it through your organization's approved private channel.

Organization settings controls identity, logo URL, theme colour, timezone, default reminder offsets, offline lifetime and notification retention. A zero offline lifetime disables cached agendas. Use a logo from an approved host. In Reports choose a date range and report type. The acknowledgement report shows the intended recipient, delivery state, attempt count and acknowledgement. Push-service acceptance establishes submission only. Check Audit Logs for operations and report exports. Audit entries contain identifiers and actions.

The worker periodically enforces retention. The organization columns cancelled_days, task_days, device_days and audit_days are available to administrators via the RLS-protected settings API. Linked tasks preserve their referenced event until eligible for removal. Use database backups to recover expired records. See DEPLOYMENT.md for backup and restore.

Verify notifications on an actual device by installing the PWA, enrolling push in Settings and selecting Test notification. Background the application, observe the generic message, open it, acknowledge and check Reports. Repeat after permission denial, device revocation, event cancellation and rescheduling. Record browser, OS, timestamps, power-saving and silent-mode settings.

Super administrators can create organizations and their first administrator or suspend a different organization from Settings. Users with delegated user.manage can manage ordinary member and viewer accounts within their tenant. Review signed-in devices under Settings. Password reset and account deactivation revoke existing sessions.

After a schedule change, use the acknowledgement report to inspect recipient jobs. A descriptive edit preserves pending reminder identities. Moving the event replaces the due times. Cancellation supersedes the pending reminders.

## Version 2.0 administration

Open Administration from the staff navigation. Roles lets a tenant administrator select a person, choose a supplemental role, set a validity period and choose a branch for Branch staff. Permission review checks effective capabilities in the selected scope. Revoke removes the selected assignment. Access from an independent applicable grant can remain.

In Records, an organization administrator can create a category. Authors create drafts and publish ordinary categories directly. Review categories require a different eligible reviewer. Submit makes the record available to that reviewer, who can approve it or return it for editing. Archive removes a published record from active work; Restore returns it to Draft. Within a draft, restoring retained historical text creates another revision. Changing a designation in User Management has no effect on privileges.

Organization settings and the technical organization directory are in Administration. For upgrade order, lost-factor procedures, service-role controls and deployment gates consult the V2 migration plan and the V1.1 MFA rollout notes.
