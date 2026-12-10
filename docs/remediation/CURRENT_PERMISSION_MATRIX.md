# Current permission matrix

This table describes ordinary authenticated application callers. Every row requires an active profile, active organization and live verified session. Roles and branch memberships come from PostgreSQL. A service key is an operator credential outside this matrix.

| Capability | Super | Admin | Editor | Member | Viewer |
|---|---|---|---|---|---|
| Read events | Tenant, except others’ private events | Same | Own or audience-visible | Same | Same |
| Create private event / edit own private | Yes | Yes | Yes | Yes | No |
| Create shared event | Tenant | Tenant | Member branches | Explicit event.create in member branch | No |
| Edit own or another shared event | Tenant | Tenant | Visible, member branch | Visible, member branch with event.update | No |
| Cancel / archive | With edit authority | Same | Member branch | Edit plus corresponding grant, or own private | No |
| Physical deletion | Retention service only | Same | Same | Same | Same |
| Create / assign / edit tasks | Tenant | Tenant | Member branch | Corresponding task grants in member branch | No |
| Change assigned task status | Yes | Yes | Yes | Individual assignee or unassigned task in member branch | No |
| Personal reminders, inbox, own push devices | Yes | Yes | Yes | Yes | Yes |
| Manage branches | Tenant | Tenant | branch.manage | branch.manage | No |
| Manage users / reset credentials | Tenant, protected super excluded | Same | user.manage, ordinary unprivileged members/viewers only | Same | No |
| Assign additional permissions | Tenant via managed accounts | Same | No | No | No |
| Read audit / reports / export | Yes | Yes | Corresponding grant | Corresponding grant | Corresponding read/export grant |
| Modify organization settings | Own tenant | Own tenant | No | No | No |
| Create organization / activate another organization | Yes | No | No | No | No |

Creation alone does not confer shared editing rights. Editing requires an active destination branch. Participants describe attendance. Audiences control visibility. Branch manager is a recorded contact independent of branch.manage. The UI exposes personal settings to every role. It gates administration menus by role/grant and archive uses the event-edit flow. PostgreSQL applies tenant and branch checks even for direct requests. The account API additionally rejects viewer principals and restricts delegated target roles. Read grants may allow a viewer to view audit records or export an authorized report. Viewers can maintain their own preferences, read receipts and acknowledgement state.

Legacy viewer profiles could carry additional write grants. Migration 002 masks them for authorization, preserves stored records and rejects new contradictory assignments. Selecting Viewer in the administration form offers read grants only.
