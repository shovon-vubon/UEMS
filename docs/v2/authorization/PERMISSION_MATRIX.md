# Permission matrix

| Role | Scope and module | Allowed | Denied or required conditions |
|---|---|---|---|
| System administrator (super) | Own organization and technical organization directory | Organization provisioning, foreign-organization activation, tenant administration, assign/revoke roles and review effective rights | Cannot activate/deactivate own organization through directory, read another person's private event/personal task, browse every generic record or read unrelated revision bodies. |
| Organization administrator | One organization | Account/branch/settings management, scoped assignment, permitted shared events/tasks, records categories, authored records, assigned reviews and audit | Cannot administer another tenant, manage protected super account or approve own submission. |
| Editor | Current member branches | Create/update shared events, publish/cancel/archive, manage tasks; own personal events/tasks | Needs event visibility and active branch; no default account administration or role assignment. |
| Staff member | Own records and permitted organization/branch views | Own private calendar, private tasks, assigned task progression, reminders | Shared editing and administrative modules require additional grants. Creation alone does not grant shared edit rights. |
| Branch staff (additional role) | Exactly one active member branch | event.create, event.update, task.create, task.assign and task.update | No default special priority, publish, cancellation, archive, branch management or private-record override. Expires/revokes independently. |
| Records author | One organization, Records module | Create and edit own drafts, submit, publish direct categories, archive, restore and inspect own retained revisions | Cannot approve own record or modify another author's draft. Review-required categories need an eligible independent reviewer. |
| Records reviewer | One organization, Records module | Review a record explicitly assigned to this reviewer, approve or return it | No access to unsubmitted drafts, another reviewer's records, author revision history or modification of submitted text. |
| Auditor | One organization, Audit Logs | Read authorized tenant audit metadata | No shared record modification, bulk private-record access or revision-body access. |
| Viewer | Authorized audiences / personal preferences | Read visible calendars/tasks, maintain own settings, reminders and receipts; permitted read-only grants | Cannot create or modify shared records or receive a new write role. |

Legacy delegated rights continue through their documented scope. Delegated user managers can manage ordinary unprivileged members/viewers under the V1.1 limits; they cannot assign V2 roles. A branch contact or position holder receives no grant from that label. Role validity, audience and concurrency checks also apply. [Decision model](../AUTHORIZATION_DESIGN.md)
