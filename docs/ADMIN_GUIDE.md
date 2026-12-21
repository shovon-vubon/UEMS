# Administration

Provision the first administrator with the operator-only npm provisioning command. Choose Branches to create, name, describe, recolour or deactivate a branch. In User Management create an individual username and temporary strong password. Assign an organization role and one or more branches. Manage updates roles, active status, additional rights and memberships. A deactivated profile loses database access even while an old access token exists. Reset password requires a new password. Deliver it through your organization's approved private channel.

Organization settings controls identity, logo URL, theme colour, timezone, default reminder offsets, offline lifetime and notification retention. A zero offline lifetime disables cached agendas. Use a logo from an approved host. In Reports choose a date range and report type. The acknowledgement report shows the intended recipient, delivery state, attempt count and acknowledgement. Push-service acceptance establishes submission only. Check Audit Logs for operations and report exports. Audit entries contain identifiers and actions.

### Event archive and deletion

Open **Administration → Organization → Event archive**. The archive lists past events you can access, oldest first. It includes manually removed occurrences. Other people's private events remain private. An event stays on its original date unless removed or cancelled.

1. Select **Due for review only**. By default, an occurrence becomes eligible 12 calendar months after its end time in the organization's timezone. Organization settings allows 1–12 months.
2. Choose **Export JSON**. Save the current event in approved private storage and verify the file. It contains the event details and identifiers, and excludes revision history, notifications and other occurrences. Keep exports out of Git and logs.
3. Choose **Approve deletion** and confirm. The same administrator must export that version within 24 hours before approving. Refreshing the page requires another download. Without approval, the event stays available.
4. The daily cleanup removes approved occurrences, their revisions, audience links and notifications. Linked tasks block removal. Edits require a fresh export and approval. The worker checks eligibility, the approver's current access and the event version again. Audit logs retain identifiers and actions under their own retention policy.

Cancelled events follow the separate automatic cleanup period, measured from their last update. Migration 202612210001 changes the previous 365-day setting to 90 days and preserves other values. Check older cancellations and backups before enabling the worker. Administrators can change this period in Organization settings. Task, device and audit retention remain separate. See DEPLOYMENT.md for backup and restore.

Verify notifications on an actual device by installing the PWA, enrolling push in Settings and selecting Test notification. Background the application, observe the generic message, open it, acknowledge and check Reports. Repeat after permission denial, device revocation, event cancellation and rescheduling. Record browser, OS, timestamps, power-saving and silent-mode settings.

Super administrators can create organizations and their first administrator or suspend a different organization from Settings. Users with delegated user.manage can manage ordinary member and viewer accounts within their tenant. Review signed-in devices under Settings. Password reset and account deactivation revoke existing sessions.

After a schedule change, use the acknowledgement report to inspect recipient jobs. A descriptive edit preserves pending reminder identities. Moving the event replaces the due times. Cancellation supersedes the pending reminders.

## Version 2.0 administration

Open Administration from the staff navigation. Roles lets a tenant administrator select a person, choose a supplemental role, set a validity period and choose a branch for Branch staff. Permission review checks effective capabilities in the selected scope. Revoke removes the selected assignment. Access from an independent applicable grant can remain.

In Records, an organization administrator can create a category. Authors create drafts and publish ordinary categories directly. Review categories require a different eligible reviewer. Submit makes the record available to that reviewer, who can approve it or return it for editing. Archive removes a published record from active work; Restore returns it to Draft. Within a draft, restoring retained historical text creates another revision. Changing a designation in User Management has no effect on privileges.

Organization settings and the technical organization directory are in Administration. For upgrade order, lost-factor procedures, service-role controls and deployment gates consult the V2 migration plan and the V1.1 MFA rollout notes.
