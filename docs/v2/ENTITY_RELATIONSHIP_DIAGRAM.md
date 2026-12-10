# Entity relationships

The [architecture diagrams](architecture/DESIGN.md) include the core identity, role, audience and administrative relationships. The following diagram expands recurrence, private history and notification delivery.

```mermaid
erDiagram
 EVENT_SERIES ||--o{ SERIES_OCCURRENCES : groups
 EVENTS ||--o| SERIES_OCCURRENCES : anchors
 EVENTS ||--|| EVENT_LIFECYCLE : describes
 EVENTS ||--o| EVENT_RESPONSIBILITIES : delegates
 EVENTS ||--o{ EVENTS_HISTORY : versions
 TASKS ||--o{ TASKS_HISTORY : versions
 EVENTS o|--o{ TASKS : links
 EVENTS o|--o{ NOTIFICATIONS : schedules
 TASKS o|--o{ NOTIFICATIONS : schedules
 NOTIFICATIONS ||--o{ PUSH_ATTEMPTS : records
 RECORD_CATEGORIES ||--o{ ADMIN_RECORDS : classifies
 ADMIN_RECORDS ||--o{ ADMIN_RECORDS_HISTORY : versions
 PROFILES ||--|| ORGANIZATION_MEMBERSHIPS : affiliates
 ORGANIZATION_MEMBERSHIPS ||--o{ MEMBERSHIP_PERMISSIONS : supplements
 BRANCHES ||--o{ BRANCH_MEMBERSHIP_HISTORY : preserves
```

The source FK definitions, nullability and deletion behavior are in the [data dictionary](DATA_DICTIONARY.md).
