# Module architecture and routing

| Route family | Module and authority |
|---|---|
| / and /calendar | Shared FullCalendar workspace, calendar range and branch filters. The root opens the calendar. /agenda remains a supported direct link. |
| /tasks, /notifications, /settings | Staff operations including private/shared tasks, receipts, MFA, sessions, offline preferences and device pairing. Settings is personal. |
| /admin, /admin/dashboard | Administrative layout with only accessible modules. The portal entry selects the first authorized module; Return to calendar preserves the Auth session. |
| /admin/user-management, /admin/branches, /admin/organization | Scoped account administration, branch settings, versioned organizational settings and system-level organization directory. |
| /admin/roles | Assign and revoke dated roles; inspect capability decisions for a selected person and scope. Tenant administrators only. |
| /admin/records | Lazy Records module. Lists only rows visible under the record RLS policy, searches titles, filters state and pages 50 records. |
| /admin/audit-logs, /admin/reports | Designated audit metadata and report capability. Older direct administration bookmarks still resolve to the administration layout. |

```mermaid
flowchart TD
 Gate --> Shell
 Shell --> Calendar
 Shell --> StaffOperations
 Shell --> AdminPortal
 AdminPortal --> Roles
 AdminPortal --> Records
 AdminPortal --> Management[Account, branch and organization operations]
 Calendar --> EventForm
 EventForm --> RecurrenceFields
 EventForm --> Lifecycle
 Records & EventForm & StaffOperations --> History
 Roles & Records & Management & Lifecycle --> Data[Shared Supabase client and error mapping]
 Data --> PostgreSQL
```

src/admin/AdminPortal.tsx is the administrative page boundary. Roles, Records and their revision views load on demand. Calendar recurrence and lifecycle components live in src/calendar. The existing operations component still hosts established settings, tasks and administration forms. Further extraction can proceed one route at a time with the current RPC contracts. The Node API keeps exclusive responsibility for password/Auth operations. No generic SQL or arbitrary module code is accepted from clients.
