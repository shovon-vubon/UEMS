# MASTER DEVELOPMENT PROMPT
# Unified Event Management System (UEMS)

## 1. ROLE AND PRIMARY OBJECTIVE

Act as a senior full-stack software engineer, software architect, database engineer, UI/UX designer, cybersecurity engineer and DevOps engineer.

Your objective is to design, develop, test and document a complete, functional, production-oriented web application named:

**Unified Event Management System (UEMS)**

The application will serve as a centralized, collaborative calendar, event scheduling, task management and notification system for a structured organization consisting of multiple branches, departments, administrators and authorized users.

The application should retain the simplicity and usability of Google Calendar while eliminating the complexity of sharing individual Google accounts, managing separate calendars and manually synchronizing information between users.

This must be a real, working application with a functional backend and persistent database. Do not create only a frontend demonstration, static dashboard or collection of mock screens.

Take ownership of the implementation from initial project setup to testing and deployment documentation.

---

## 2. DEVELOPMENT INSTRUCTIONS

Follow these instructions throughout the entire development process:

- Inspect the existing project directory before making changes.
- If the directory is empty, initialize the complete project.
- Create a structured implementation plan before writing major components.
- Maintain an IMPLEMENTATION_PLAN.md file with completed and pending tasks.
- Implement features systematically according to their dependencies.
- Write complete, modular, maintainable and documented code.
- Do not leave essential functionality as TODO comments or placeholders.
- Do not use hardcoded data in production functionality.
- Use fictional seed data for demonstration and testing.
- Use current, stable and mutually compatible package versions.
- Verify library documentation before using unfamiliar APIs.
- Install all required dependencies.
- Execute database migrations where the environment permits.
- Run the application locally and verify its functionality.
- Run linting, type checking, unit tests, integration tests and production builds.
- Identify and resolve errors before declaring completion.
- Do not repeatedly ask for confirmation regarding ordinary engineering decisions.
- Make reasonable technical decisions independently and document them.
- Never silently remove requirements because they are difficult.
- Clearly document any features that cannot be completed due to environmental or platform limitations.
- Never expose passwords, API keys or database credentials.
- Never claim a feature works unless it has been implemented and appropriately verified.

The final application should be usable by non-technical organizational personnel.

---

## 3. CORE PROJECT CONCEPT

Build one centralized organizational calendar platform with the following principles:

- One central database.
- One organizational calendar system.
- Multiple independent branches and departments.
- Multiple authorized contributors.
- Automatic real-time synchronization.
- Centralized user and permission management.
- Date-wise event and task visualization.
- Automatic notifications and reminders.
- Cross-platform accessibility.
- Minimal operational complexity.

Users must not be required to share Gmail accounts or connect individual Google Calendars.

All users should communicate with the same backend through individual organizational accounts.

Whenever an authorized user creates, updates, reschedules or cancels an event, the change should automatically become visible to all other users who have permission to access that event.

---

## 4. RECOMMENDED TECHNOLOGY STACK

Use the following technology stack unless a documented compatibility issue requires an alternative.

### Frontend

- React
- TypeScript
- Vite
- Tailwind CSS
- FullCalendar
- React Router
- TanStack Query
- React Hook Form
- Zod
- Lucide React icons
- date-fns with appropriate timezone support

### Backend

- Supabase
- PostgreSQL
- Supabase Authentication
- Supabase Realtime
- Supabase Row Level Security
- Supabase Edge Functions
- PostgreSQL database functions and triggers where appropriate

### Notifications

- Standard Web Push API
- VAPID authentication
- Service Workers
- Server-side scheduled notification processing
- Persistent notification delivery queue

### Progressive Web Application

- Web App Manifest
- Service Worker
- Vite PWA plugin or equivalent compatible solution
- IndexedDB for authorized offline data where permitted

### Testing

- Vitest
- React Testing Library
- Playwright
- Database permission and RLS tests

### Deployment

- Docker
- Docker Compose where appropriate
- HTTPS-enabled deployment
- Supabase cloud or self-hosted Supabase
- Support for a privately hosted organizational environment

Avoid unnecessary paid dependencies.

Use FullCalendar's freely available features unless a requirement explicitly justifies a paid feature.

---

## 5. USER INTERFACE AND DESIGN PHILOSOPHY

The application should visually resemble the simplicity and usability of Google Calendar, without directly copying Google's branding.

Design priorities:

- Minimalist appearance.
- Mobile-first design.
- Professional organizational interface.
- Clean typography.
- Large and accessible touch targets.
- Minimal number of navigation steps.
- Smooth transitions.
- Responsive layouts.
- Excellent readability.
- Fast loading.
- Light and dark themes.
- Consistent branch colours.
- No unnecessary dashboard clutter.
- No decorative gradients or excessive animations.

Use a professional colour palette consisting of:

- Dark forest green as the primary organizational colour.
- White and off-white backgrounds.
- Neutral grey secondary elements.
- Distinct colours for individual branches.
- Red for urgent alerts and overdue tasks.
- Amber for warnings and tentative events.
- Green for confirmed or completed activities.

Allow administrators to customize the organization name, logo and primary theme colour.

The application should work correctly on mobile phones, tablets, laptops and desktop computers.

---

## 6. APPLICATION NAVIGATION

### Mobile navigation

Create a simple bottom navigation bar containing:

1. Calendar
2. Tasks
3. Notifications
4. Settings

Administrative functions should appear only for authorized users.

Provide a floating plus button for creating events or tasks.

### Desktop navigation

Create a collapsible left sidebar containing:

- Dashboard
- Calendar
- Today
- Upcoming Events
- Forecast Events
- Tasks
- Notifications
- Branches
- Reports
- User Management
- Audit Logs
- Settings

Hide unauthorized menu items.

### Top navigation

Include:

- Organization logo
- Current month and year
- Today button
- Previous and next date controls
- Search button
- Notification indicator
- User profile
- Calendar view selector

---

## 7. AUTHENTICATION SYSTEM

Implement secure organizational authentication.

Requirements:

- No mandatory Google account.
- No mandatory social media login.
- No public user registration by default.
- Administrator-created user accounts.
- Unique organizational usernames.
- Password-based login.
- Secure session management.
- Logout functionality.
- Password change functionality.
- Administrator-assisted password reset.
- Account activation and deactivation.
- Optional multi-factor authentication.
- Login rate limiting.
- Secure password handling through the authentication provider.

If Supabase requires an email-based authentication identifier, implement a secure server-side username-to-authentication-identifier mechanism.

Do not expose privileged authentication operations or the Supabase service-role key to the frontend.

Do not invent email addresses belonging to real external domains.

Implement controlled first-administrator provisioning using a secure initialization mechanism.

Never ship default production administrator credentials.

### Login page

Design a clean login page containing:

- Organization logo
- Organization name
- Username field
- Password field
- Show/hide password
- Remember session option
- Login button
- Password assistance instructions

Once authenticated, users should remain signed in according to configurable security and session policies.

---

## 8. USER ROLES AND ACCESS CONTROL

Implement role-based and branch-level access control.

### SUPER ADMIN

Capabilities:

- Manage the entire system.
- Create and manage organizations.
- Create administrators.
- Configure global settings.
- Manage security policies.
- View authorized system audit records.
- Activate and deactivate organizational accounts.

### ORGANIZATION ADMIN

Capabilities:

- Manage organizational users.
- Create and edit branches.
- Assign users to branches.
- Assign roles and permissions.
- Create and edit organizational events.
- Manage tasks.
- Manage important notifications.
- Access authorized reports.
- View organizational activity history.

### BRANCH ADMIN / EDITOR

Capabilities:

- Create events for authorized branches.
- Edit events belonging to authorized branches.
- Reschedule events.
- Cancel events.
- Assign tasks where permitted.
- Mark events as important.
- Set organizational reminders where permitted.
- View events from other branches when authorized.

### STANDARD MEMBER

Capabilities:

- View permitted events.
- Create personal events.
- View assigned tasks.
- Update personal task completion status.
- Set personal reminders.
- Acknowledge notifications.
- Create organizational events only when explicitly granted permission.

### VIEWER

Capabilities:

- View authorized calendars.
- View permitted upcoming events.
- Receive notifications.
- Acknowledge alerts.
- Set personal reminders.

### Granular permissions

Support configurable permissions such as:

- event.create
- event.read
- event.update
- event.cancel
- event.delete
- event.publish
- event.mark_important
- task.create
- task.assign
- task.update
- user.manage
- branch.manage
- report.view
- report.export
- audit.view

A user may belong to multiple branches.

Implement authorization at both the backend and database levels.

Frontend visibility controls are not sufficient for security.

Use PostgreSQL Row Level Security to ensure users cannot retrieve or modify unauthorized records through direct API requests.

---

## 9. BRANCH AND DEPARTMENT MANAGEMENT

Provide an administrator interface for creating independent branches or departments.

Use the following fictional demonstration branches:

- GS Branch
- AQ Branch
- Area Branch
- Administration Branch
- Technical Branch
- Forecast Events

Each branch must support:

- Unique identifier
- Branch name
- Short name
- Description
- Assigned colour
- Branch administrator
- Assigned members
- Visibility permissions
- Active/inactive status

Allow administrators to add, remove, rename and recolour branches.

Each branch should function as an independent calendar category within the centralized system.

Users must be able to show or hide individual branches using colour-coded checkboxes, similar to Google Calendar.

Filtering must never bypass authorization rules.

Persist individual calendar filter preferences.

---

## 10. CALENDAR MODULE

This is the primary application module.

Implement the following calendar views:

### Agenda view

Display events in chronological order grouped by date.

Each event card should show:

- Event title
- Start time
- End time
- Branch colour
- Priority indicator
- Event status
- Reminder indicator
- Task indicator where applicable

### Day view

Display all events for one selected day using an hourly timeline.

### Three-day view

Display three consecutive days side by side.

The design should resemble a traditional three-day mobile calendar with vertical hourly slots and colour-coded events.

### Week view

Display seven days with time-based event positioning.

### Month view

Display the entire month with event indicators and summaries.

### Year navigation

Allow users to navigate quickly between months and years.

### Calendar functionality

Implement:

- Date navigation
- Today button
- Date picker
- Current time indicator
- All-day events
- Multi-day events
- Recurring events
- Event search
- Event category filters
- Priority filters
- Status filters
- Upcoming event list
- Drag-and-drop rescheduling for authorized users
- Event resizing
- Conflict warnings
- Mobile-friendly event creation
- Empty-state handling
- Loading-state handling
- Error-state handling

Ask for confirmation before committing significant drag-and-drop schedule changes.

Implement timezone-aware date handling.

Use Asia/Dhaka as the default organization timezone.

Store timestamps consistently in UTC and display them using the configured timezone.

---

## 11. EVENT CREATION AND MANAGEMENT

Implement a simple and intuitive event creation form.

### Required event fields

- Event title
- Start date
- Start time
- End date
- End time
- Branch/category

### Optional event fields

- Description
- Location
- Organizer
- Assigned participants
- Assigned branches
- Visibility restrictions
- Priority
- Event status
- Reminder schedule
- Recurrence rule
- All-day option
- Attachments, only if explicitly enabled by the organization

### Event priority levels

- Normal
- Important
- Urgent

### Event statuses

- Draft
- Forecast/Tentative
- Confirmed
- In Progress
- Completed
- Postponed
- Cancelled

Event status and event priority must be separate properties.

### Event operations

Implement:

- Create
- View
- Edit
- Duplicate
- Reschedule
- Change branch
- Change priority
- Confirm tentative event
- Cancel
- Archive
- Restore where authorized

Prefer cancellation and soft deletion over permanent removal.

Display appropriate confirmation dialogs.

Record who created the event, who last modified it and when changes occurred.

### Event detail page

Display:

- Event title
- Date and time
- Duration
- Branch
- Organizer
- Description
- Participants
- Priority
- Status
- Reminder settings
- Last updated information
- Authorized editing controls

---

## 12. EVENT VISIBILITY AND SHARING

Users should not need to manually exchange email addresses.

Provide event visibility options:

- All authorized organizational members
- Selected branches
- Selected users
- Creator only

Allow administrators to define default visibility policies.

Users must only receive event data that they are authorized to access.

Do not transmit restricted event information to unauthorized clients and merely hide it in the interface.

Ensure that:

- Calendar queries respect permissions.
- Search results respect permissions.
- Real-time subscriptions respect permissions.
- Notifications respect permissions.
- Reports respect permissions.
- Offline caches respect permissions.

---

## 13. FORECAST CALENDAR

Implement a separate forecast or tentative event category.

Forecast events represent proposed activities that have not yet been confirmed.

Requirements:

- Display tentative events differently from confirmed events.
- Use a dashed border or distinct visual indicator.
- Allow users to filter forecast events.
- Allow authorized personnel to confirm or reject them.
- Allow confirmation without recreating the event.
- Preserve event modification history.
- Avoid sending mandatory alarms for tentative events unless explicitly configured.

---

## 14. TASK MANAGEMENT MODULE

Build a task management system integrated with the calendar.

Each task should contain:

- Task title
- Description
- Created by
- Assigned user
- Assigned branch
- Start date
- Due date
- Due time
- Priority
- Status
- Completion timestamp
- Reminder settings
- Optional linked event

### Task statuses

- Pending
- In Progress
- Completed
- Overdue
- Cancelled

### Task interface

Provide:

- My Tasks
- Assigned Tasks
- Branch Tasks
- Today's Tasks
- Upcoming Tasks
- Overdue Tasks
- Completed Tasks

Allow authorized users to assign tasks to individuals or branches.

Allow users to mark their assigned tasks as completed.

Tasks with deadlines must optionally appear on the main calendar.

Automatically derive overdue status from the deadline and completion state.

Provide appropriate task completion and deadline reminders.

---

## 15. REAL-TIME SYNCHRONIZATION

Implement real-time synchronization using Supabase Realtime or an equivalent secure mechanism.

Example:

User A creates an event.

User B, who is authorized to view that event, should see it appear without refreshing the application.

If User A reschedules or cancels the event, User B's calendar should update automatically.

Implement:

- Real-time event updates
- Real-time task updates
- Real-time notification updates
- Query cache invalidation
- Reconnection handling
- Automatic synchronization after reconnecting
- Subscription cleanup
- Authorization-aware subscriptions
- Duplicate update prevention

Use optimistic updates only where appropriate.

If an operation fails, roll back optimistic changes and display an understandable error.

### Concurrent editing

Implement optimistic concurrency control using an event version number or equivalent mechanism.

If two users edit the same event simultaneously, prevent silent overwriting.

Show a conflict message and allow the user to reload the latest event information.

---

## 16. NOTIFICATION AND REMINDER ENGINE

This is a critical system requirement.

Do not rely on frontend JavaScript timers for scheduled reminders.

Implement a persistent server-side reminder engine.

### Reminder configuration

Allow event creators and authorized users to configure reminders such as:

- At event time
- 5 minutes before
- 10 minutes before
- 15 minutes before
- 30 minutes before
- 1 hour before
- 2 hours before
- 1 day before
- 2 days before
- 1 week before
- Custom reminder date and time

Support multiple reminders for one event.

Differentiate between organizational reminders and personal reminders.

### Notification types

- Upcoming event
- Important event
- Urgent event
- Event rescheduled
- Event cancelled
- New task assigned
- Task deadline approaching
- Task overdue
- Administrative announcement

### Server-side reminder architecture

Implement:

1. Store reminder configurations in PostgreSQL.
2. Calculate the reminder's scheduled UTC timestamp.
3. Generate notification jobs for authorized recipients.
4. Process due jobs using a server-side scheduler.
5. Dispatch Web Push notifications.
6. Record delivery attempts.
7. Retry temporary delivery failures.
8. Disable expired or invalid push subscriptions.
9. Prevent duplicate notification delivery.
10. Reconcile pending jobs when events change.

Implement durable job processing with appropriate transaction locking or an equivalent atomic claiming mechanism.

Use idempotency keys.

Support retry backoff.

Use a configurable scheduler interval.

Do not send outdated reminders for cancelled events.

Recheck event status and recipient authorization before dispatch.

---

## 17. IMPORTANT EVENTS AND ALARM SYSTEM

Provide a clear option to mark an event as Important or Urgent.

When an important event is created:

- Display a visible priority indicator.
- Apply configured reminder schedules.
- Notify authorized recipients.
- Allow acknowledgement.
- Allow personal snoozing where supported.
- Record acknowledgement timestamps.

Create an acknowledgement dashboard for authorized administrators.

Show:

- Intended recipients
- Notification dispatch status
- Failed delivery attempts
- Acknowledged users
- Pending acknowledgements

Do not interpret successful push submission as proof that the user saw the notification.

Distinguish clearly between:

- Queued
- Dispatch attempted
- Accepted by push service
- Failed
- Acknowledged

### Alarm limitations

A pure web application cannot guarantee native alarm-clock functionality, continuous background audio, exact delivery timing or bypassing silent mode and Do Not Disturb.

Do not pretend otherwise.

Implement the strongest legitimate Web Push notification functionality supported by each platform.

Provide a clear user-facing explanation of notification permissions and device limitations.

Design the backend so that native Android and iOS alarm capabilities can be added later without redesigning the system.

---

## 18. NOTIFICATION CENTRE

Create an in-app notification centre.

Features:

- Unread notification count
- Read/unread status
- Important notification filter
- Date-wise grouping
- Notification history
- Mark individual notification as read
- Mark all as read
- Event detail navigation
- Acknowledge important notifications
- Notification preferences
- Device notification settings

Provide a test notification button so users can verify their device configuration.

Respect accessibility requirements.

---

## 19. PROGRESSIVE WEB APP REQUIREMENTS

The application must be installable as a Progressive Web App.

Implement:

- Valid Web App Manifest
- Application icons
- 192×192 icon
- 512×512 icon
- Maskable icon
- Standalone display mode
- Theme colours
- Service Worker registration
- Installability checks
- Installation guidance
- Application update handling
- Offline fallback page
- Web Push support

### Android

Support Add to Home Screen or browser-based installation where available.

### iOS

Provide instructions for adding the application to the home screen using Safari.

Support Web Push on compatible installed iOS home-screen web apps.

### Desktop

Support browser-based PWA installation where available.

### Startup behaviour

When opened, the application should:

- Restore the authenticated session if still valid.
- Open the Today or Agenda view by default.
- Display upcoming authorized events.
- Synchronize with the server.
- Restore user preferences.

Do not force users to enter their credentials on every launch unless required by security policy.

---

## 20. HOME-SCREEN WIDGET STRATEGY

The desired long-term interface includes a home-screen agenda widget similar to Google Calendar.

Recognize that a normal PWA cannot provide a conventional Android App Widget or iOS WidgetKit widget.

Implement the following strategy.

### Phase A: Web-based alternative

Create a compact Today and Upcoming Agenda page optimized for immediate access.

Requirements:

- Minimal header
- Current date
- Today's events
- Upcoming events
- Colour-coded event cards
- Important event indicators
- Task deadlines
- Automatic refresh
- Responsive compact layout

Provide a dedicated route such as /agenda.

Support launching the installed PWA directly into this view.

### Phase B: Optional Android companion application

Prepare a separate Android companion application using:

- Kotlin
- Jetpack Glance
- Android App Widgets
- Secure authenticated backend access

The Android companion should reuse the same backend.

It should not duplicate the entire calendar management application.

Widget requirements:

- Today's date
- Upcoming authorized events
- Event start times
- Branch colours
- Important event indicators
- Empty-state message
- Refresh mechanism
- Tap event to open the relevant event in the web application

Respect Android widget update restrictions.

Do not promise continuous real-time home-screen widget updates.

Do not store privileged credentials in the companion application.

### Phase C: Future iOS widget

Document an integration architecture using Swift and WidgetKit.

Do not make the initial PWA release dependent on Apple developer tools or an iOS build environment.

Prioritize the complete PWA first.

If the environment supports Android development, implement and test the Android companion after the PWA passes its acceptance tests. Otherwise, document the precise implementation and remaining steps.

---

## 21. OFFLINE FUNCTIONALITY

Implement controlled offline functionality.

When internet access is unavailable:

- Show an offline indicator.
- Display the last successful synchronization time.
- Allow access to previously cached authorized non-sensitive calendar information where organizational policy permits.
- Restore synchronization when connectivity returns.

For the initial release, prefer offline read-only mode.

Do not permit uncontrolled offline writes that may introduce conflicting schedules.

Use IndexedDB for explicitly permitted offline calendar data.

Do not cache sensitive API responses indiscriminately.

Do not cache authentication secrets through the Service Worker.

Clear relevant cached information when the user logs out or changes account.

Provide an administrator-controlled setting to disable offline event caching entirely.

Clearly explain that offline access cannot guarantee receipt of new server-side notifications.

---

## 22. SEARCH AND FILTERING

Implement fast, permission-aware search.

Searchable fields should include:

- Event title
- Event description
- Branch
- Organizer
- Task title
- Date range
- Event status
- Event priority

Provide filtering by:

- Branch
- Date
- Event type
- Status
- Priority
- Assigned user, where permitted
- Confirmed or forecast events

Use appropriate PostgreSQL indexes.

Implement pagination or bounded date-range queries.

Do not load the entire organization's calendar history unnecessarily.

---

## 23. DATABASE ARCHITECTURE

Design a normalized PostgreSQL database.

At minimum, implement the following entities:

### organizations

- id
- name
- slug
- logo_url
- timezone
- settings
- is_active
- created_at
- updated_at

### profiles

- id
- auth_user_id
- username
- full_name
- display_name
- is_active
- created_at
- updated_at

### organization_memberships

- id
- organization_id
- user_id
- role_id
- membership_status

### branches

- id
- organization_id
- name
- short_name
- description
- color
- is_active
- created_at
- updated_at

### branch_memberships

- id
- branch_id
- user_id
- role_id
- created_at

### roles

- id
- organization_id
- name
- description

### permissions

- id
- permission_key
- description

### role_permissions

- role_id
- permission_id

### events

- id
- organization_id
- branch_id
- title
- description
- location
- organizer_id
- start_at
- end_at
- all_day
- timezone
- priority
- status
- visibility
- recurrence_rule
- created_by
- updated_by
- version
- created_at
- updated_at
- deleted_at

### event_participants

- id
- event_id
- user_id
- participation_status

### event_audience

- id
- event_id
- audience_type
- target_user_id
- target_branch_id

### event_reminders

- id
- event_id
- created_by
- reminder_type
- offset_minutes
- custom_reminder_at
- is_active
- created_at

### tasks

- id
- organization_id
- branch_id
- event_id
- title
- description
- assigned_user_id
- assigned_branch_id
- priority
- status
- start_at
- due_at
- completed_at
- created_by
- created_at
- updated_at
- version

### notifications

- id
- organization_id
- recipient_id
- event_id
- task_id
- notification_type
- title
- body
- priority
- is_read
- requires_acknowledgement
- acknowledged_at
- created_at

### push_subscriptions

- id
- user_id
- endpoint
- public_key
- auth_secret
- device_name
- is_active
- created_at
- last_used_at

### notification_jobs

- id
- organization_id
- recipient_id
- reminder_id
- event_id
- task_id
- scheduled_at
- job_status
- attempts
- max_attempts
- next_attempt_at
- idempotency_key
- last_error
- created_at
- processed_at

### audit_logs

- id
- organization_id
- actor_id
- action
- entity_type
- entity_id
- sanitized_previous_values
- sanitized_new_values
- created_at

### user_preferences

- user_id
- default_calendar_view
- theme
- visible_branches
- timezone
- notification_preferences
- offline_preferences

Expand or revise this schema where necessary for correctness.

Implement:

- Primary keys
- Foreign keys
- Appropriate unique constraints
- Check constraints
- Organization isolation
- Referential integrity
- Database indexes
- Timestamp management
- Transaction-safe operations
- Row Level Security policies
- Database migrations
- Fictional seed data

Ensure that relationships cannot accidentally connect records belonging to different organizations.

Use database constraints to enforce valid date ranges and appropriate audience targets.

Handle recurring event exceptions and cancellations correctly.

---

## 24. ADMINISTRATIVE DASHBOARD

Create a simple administration panel.

Display:

- Total active users
- Active branches
- Upcoming events
- Important upcoming events
- Pending tasks
- Overdue tasks
- Pending acknowledgements
- Notification failures

Administrative controls should include:

- Create users
- Edit users
- Deactivate users
- Reset credentials securely
- Assign roles
- Assign branches
- Create branches
- Manage branch colours
- Configure organization settings
- Configure reminder defaults
- Manage notification policies
- Manage offline access policies
- View authorized audit logs

Avoid unnecessary analytics and decorative charts.

Prioritize functionality and simplicity.

---

## 25. REPORT GENERATION

Provide permission-aware report functionality.

Reports should include:

- Daily event schedule
- Weekly event schedule
- Monthly event summary
- Branch-wise event schedule
- Upcoming important events
- Task status report
- Overdue task report
- Notification acknowledgement report

Support:

- Printable HTML layouts
- Browser printing
- PDF printing through the browser
- CSV export where appropriate

Ensure exported reports contain only information the requesting user is authorized to access.

Provide an organizational header with report title, date range and generation timestamp.

Prevent CSV formula injection.

Log sensitive report exports where organizational policy requires it.

---

## 26. SECURITY REQUIREMENTS

Treat security as a core architectural requirement.

The system may eventually be deployed within an organization with confidential information.

Use fictional information during development.

Do not transmit real organizational schedules or sensitive information to external development services.

Implement:

- HTTPS enforcement in production
- Secure authentication
- Strong password policies
- Optional MFA
- Role-based access control
- Branch-level access control
- Database Row Level Security
- Organization isolation
- Input validation
- Output sanitization
- SQL injection prevention
- Cross-site scripting prevention
- CSRF protection where applicable
- Rate limiting
- Session expiration
- Device/session revocation
- Secure server-side secret management
- Safe error messages
- Audit logging
- Backup and recovery documentation
- Restricted file access if attachments are enabled

Never expose:

- Supabase service-role key
- Database credentials
- VAPID private key
- Privileged administrator endpoints
- Sensitive information in client-side logs

### Notification privacy

By default, lock-screen notifications should avoid exposing sensitive event titles, descriptions, participants or locations.

Use generic notification text such as:

"You have an important upcoming event. Open UEMS to view details."

Allow only authorized organizational policy changes to this behaviour.

### Data retention

Implement configurable retention policies for:

- Notifications
- Cancelled events
- Archived tasks
- Audit logs
- Push subscriptions

### Security verification

Write automated negative tests proving that:

- Unauthorized users cannot access restricted events.
- Users cannot access other organizations' information.
- Viewers cannot modify organizational events.
- Branch editors cannot modify unauthorized branches.
- Deactivated users cannot access protected records.
- Normal users cannot promote themselves.
- Users cannot bypass visibility restrictions through direct API calls.
- Unauthorized notification recipients cannot obtain restricted event information.

Do not describe the application as security-certified or approved for classified information.

Document that formal security assessment and organizational authorization are required before sensitive deployment.

---

## 27. AUDIT LOGGING

Implement tamper-resistant, server-side audit logging for significant operations.

Record:

- Event creation
- Event modification
- Event rescheduling
- Event cancellation
- Event deletion
- Task assignment
- Task modification
- Role changes
- Permission changes
- Account activation/deactivation
- Branch configuration changes
- Important notification acknowledgement
- Authorized report export

Audit logs should include:

- Actor
- Action
- Timestamp
- Affected entity
- Appropriate sanitized change summary

Do not store passwords, authentication tokens or unnecessary sensitive information in audit records.

Normal users must not be able to modify or delete audit logs.

---

## 28. PERFORMANCE AND RELIABILITY

Optimize the application for smooth mobile performance and relatively slow internet connections.

Implement:

- Lazy loading
- Code splitting
- Efficient database queries
- Calendar date-range fetching
- Query caching
- Realtime subscription cleanup
- Loading skeletons
- Graceful error handling
- Network retry mechanisms
- Database indexing
- Accessible mobile layouts

Design for an initial deployment of approximately 20–100 concurrent users, with the ability to scale later.

Do not introduce unnecessary microservices.

Prefer a modular monolithic architecture with clearly separated application modules.

---

## 29. ACCESSIBILITY

Implement accessible design throughout the application.

Requirements:

- Semantic HTML
- Keyboard navigation
- Visible focus indicators
- Screen-reader labels
- Sufficient colour contrast
- Accessible form validation
- Accessible modal dialogs
- Responsive text sizes
- Touch-friendly controls
- Do not communicate priority or status through colour alone

Support English initially.

Prepare the architecture for future Bengali localization using an internationalization-friendly structure.

---

## 30. PROJECT DIRECTORY STRUCTURE

Maintain a clean repository structure similar to:

    uems/
    ├── src/
    │   ├── app/
    │   ├── assets/
    │   ├── components/
    │   │   ├── calendar/
    │   │   ├── events/
    │   │   ├── tasks/
    │   │   ├── notifications/
    │   │   ├── admin/
    │   │   ├── auth/
    │   │   ├── layout/
    │   │   └── common/
    │   ├── features/
    │   ├── hooks/
    │   ├── pages/
    │   ├── services/
    │   ├── lib/
    │   ├── types/
    │   ├── utils/
    │   └── styles/
    ├── public/
    │   ├── icons/
    │   └── manifest.webmanifest
    ├── supabase/
    │   ├── migrations/
    │   ├── functions/
    │   ├── tests/
    │   └── seed.sql
    ├── android-widget/
    ├── tests/
    │   ├── unit/
    │   ├── integration/
    │   └── e2e/
    ├── scripts/
    ├── docs/
    ├── .env.example
    ├── .gitignore
    ├── Dockerfile
    ├── docker-compose.yml
    ├── package.json
    ├── README.md
    ├── AGENTS.md
    ├── IMPLEMENTATION_PLAN.md
    └── SECURITY.md

Adapt this structure if necessary while preserving clear separation of concerns.

Generate an AGENTS.md file that documents repository conventions, architecture decisions, required commands, testing procedures and security rules for future coding agents.

---

## 31. DEMONSTRATION DATA

Provide realistic but entirely fictional demonstration data.

Create:

- One demonstration organization
- Five demonstration branches
- One organization administrator
- Multiple branch editors
- Standard members
- Viewers
- At least 20 sample events
- Multiple future and past events
- Important events
- Forecast events
- Recurring events
- Assigned tasks
- Overdue tasks
- Completed tasks
- Example notifications

Example event titles:

- Weekly Administrative Review
- Department Coordination Meeting
- Technical Maintenance Review
- Monthly Performance Review
- Training Session
- Report Submission
- Annual Planning Meeting
- Resource Allocation Discussion

Do not use real names, real military activity schedules or confidential operational details.

Use a development-only account initialization script with credentials provided securely through environment variables.

Prevent demonstration account creation in production environments by default.

---

## 32. TESTING REQUIREMENTS

### Unit tests

Test:

- Date calculations
- Timezone conversion
- Reminder calculation
- Event validation
- Task deadline calculation
- Permission evaluation
- Notification job generation
- Recurrence handling
- Event conflict detection

### Integration tests

Test:

- Authentication
- User provisioning
- Database queries
- Event CRUD operations
- Task management
- Branch management
- Real-time updates
- Notification scheduling
- Notification cancellation and rescheduling
- Audit logging
- Database security policies

### End-to-end tests

Use Playwright to verify:

1. Administrator logs in.
2. Administrator creates a branch.
3. Administrator creates or provisions users.
4. Branch editor logs in.
5. Branch editor creates an event.
6. Authorized second user sees the event.
7. Event is updated.
8. Authorized second user sees the updated information.
9. A viewer cannot edit the event.
10. Unauthorized user cannot access restricted event data.
11. Important event reminder is scheduled.
12. Notification processing is executed using a controlled test environment.
13. User acknowledges the notification.
14. Administrator views acknowledgement status.
15. Task is assigned and completed.
16. User logs out.
17. Protected pages become inaccessible.

Test both mobile and desktop viewport sizes.

Test offline behaviour and reconnection.

Use mocked push providers where needed for deterministic automated testing.

Separately document manual real-device notification tests because browser push delivery depends on actual browser and operating-system conditions.

---

## 33. DOCUMENTATION REQUIREMENTS

Generate comprehensive documentation.

### README.md

Include:

- Project overview
- Main features
- Technology stack
- Prerequisites
- Installation instructions
- Environment variable configuration
- Database setup
- Migration instructions
- Seed data setup
- Development commands
- Testing commands
- Production build instructions
- Troubleshooting

### docs/ARCHITECTURE.md

Include:

- System architecture
- Component relationships
- Database architecture
- Authentication flow
- Event synchronization flow
- Notification workflow
- Permission model
- Offline data strategy
- Mermaid architecture diagrams

### docs/DEPLOYMENT.md

Include:

- Local deployment
- Supabase cloud deployment
- Self-hosted deployment
- Docker deployment
- HTTPS configuration
- Domain configuration
- Backup procedures
- Recovery procedures
- Environment configuration
- Scheduler setup
- Monitoring recommendations

### docs/USER_GUIDE.md

Provide simple instructions for:

- Logging in
- Viewing calendars
- Filtering branches
- Creating events
- Editing events
- Marking important events
- Setting reminders
- Managing tasks
- Installing the PWA on Android
- Installing the PWA on iPhone
- Enabling notifications
- Acknowledging alerts

### docs/ADMIN_GUIDE.md

Explain:

- User provisioning
- Role assignment
- Branch creation
- Permission management
- Organization configuration
- Audit logs
- Notification monitoring
- Account deactivation
- Data retention
- Backup and recovery

### SECURITY.md

Document:

- Security architecture
- Supported security features
- Known limitations
- Responsible vulnerability reporting
- Production hardening checklist
- Required independent security review

---

## 34. DEVELOPMENT PHASES

Execute development in the following order.

### Phase 1: Project foundation

- Initialize repository.
- Configure React and TypeScript.
- Install dependencies.
- Configure Tailwind CSS.
- Establish layout and navigation.
- Configure linting and formatting.
- Set up testing infrastructure.
- Establish project documentation.

### Phase 2: Database and authentication

- Configure Supabase.
- Create database migrations.
- Implement database schema.
- Implement authentication.
- Implement organization membership.
- Implement roles and permissions.
- Implement Row Level Security.
- Create development seed data.

### Phase 3: Calendar functionality

- Integrate FullCalendar.
- Implement calendar views.
- Implement event creation.
- Implement editing and cancellation.
- Implement branch filters.
- Implement event permissions.
- Implement search.
- Implement recurring events.

### Phase 4: Multi-user collaboration

- Implement real-time synchronization.
- Implement concurrent editing protection.
- Implement audience restrictions.
- Implement activity logging.
- Verify collaboration using multiple test accounts.

### Phase 5: Task management

- Implement task database functionality.
- Implement task assignment.
- Implement deadlines.
- Implement task completion.
- Integrate tasks into the calendar.

### Phase 6: Notification engine

- Implement push subscription registration.
- Implement notification job generation.
- Implement scheduled job processing.
- Implement retries and deduplication.
- Implement acknowledgement tracking.
- Implement notification centre.
- Implement rescheduling and cancellation reconciliation.

### Phase 7: PWA functionality

- Implement manifest.
- Generate original application icons.
- Configure Service Worker.
- Implement installation flow.
- Implement offline fallback.
- Implement controlled offline caching.
- Verify update behaviour.

### Phase 8: Administrative functionality

- Implement administrative dashboard.
- Implement user management.
- Implement branch management.
- Implement organizational settings.
- Implement audit log interface.
- Implement reports and export.

### Phase 9: Quality assurance

- Run unit tests.
- Run integration tests.
- Run end-to-end tests.
- Verify database security.
- Verify responsive design.
- Verify accessibility.
- Verify production build.
- Fix identified defects.

### Phase 10: Deployment preparation

- Create Docker configuration.
- Document environment variables.
- Document deployment procedures.
- Document security limitations.
- Document backup and recovery.
- Provide complete installation instructions.

### Phase 11: Optional native companion

Only begin after the core PWA is functioning and tested.

Implement the Android home-screen widget where the available development environment permits.

Document the future iOS WidgetKit integration.

---

## 35. ACCEPTANCE CRITERIA

The core project is considered complete only when the following conditions are satisfied:

- Users can securely log in using individual organizational accounts.
- Administrators can create and manage users.
- Administrators can create and manage colour-coded branches.
- Authorized users can create, edit and cancel events.
- Users can view permitted events in agenda, day, three-day, week and month views.
- Branch filters work.
- Multiple users receive real-time calendar updates.
- Restricted events remain inaccessible to unauthorized users.
- Users can create and manage tasks according to permissions.
- Important events support scheduled reminders.
- Notification processing continues independently of an open frontend session.
- Notification acknowledgements are recorded.
- Reminder jobs are correctly updated when events are rescheduled or cancelled.
- Users can install the application as a PWA on supported devices.
- The application handles offline and reconnection states.
- Administrative controls function correctly.
- Audit logs are generated.
- Reports respect permissions.
- The application is responsive on mobile and desktop.
- Database security policies are tested.
- No production secrets are committed.
- Type checking passes.
- Linting passes.
- Automated tests pass or remaining failures are explicitly documented.
- A production build succeeds.
- Installation and deployment documentation is complete.

Native widget functionality must be tracked separately from PWA completion.

Do not claim native widget or alarm capabilities are available unless the corresponding implementation has actually been built and tested.

---

## 36. FINAL DELIVERY INSTRUCTIONS

Do not stop after generating an implementation plan.

Proceed with actual implementation.

Do not return only code snippets in chat.

Create the complete application files directly inside the project repository.

Maintain progress in IMPLEMENTATION_PLAN.md throughout development.

At the end, provide:

1. A concise summary of implemented functionality.
2. Complete project directory structure.
3. Local installation commands.
4. Environment variable setup instructions.
5. Database migration instructions.
6. Development account provisioning instructions.
7. Commands to run the application.
8. Commands to run automated tests.
9. Commands to create the production build.
10. Deployment instructions.
11. Test execution results.
12. Security considerations.
13. Known limitations.
14. Remaining optional features.
15. Instructions for installing the PWA on Android and iPhone.

If an external service, credential, browser permission, Android SDK or unavailable tool prevents completion of a feature, implement everything possible locally and clearly explain the exact remaining setup.

Do not fabricate successful deployments, notification deliveries or test results.

Build the simplest reliable implementation that satisfies the requirements.

The final product must be a clean, professional, secure-by-design, centralized collaborative calendar application that is easy for ordinary organizational personnel to use.

Begin by inspecting the repository and creating the implementation plan. Then proceed immediately with development.