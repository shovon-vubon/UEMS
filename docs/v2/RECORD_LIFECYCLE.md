# Lifecycle and restoration

## Calendar and tasks

| Historical status | Publication | Scheduling | Completion |
|---|---|---|---|
| Draft | Draft | Unspecified | Unspecified |
| Forecast | Published | Tentative | Unspecified |
| Confirmed | Published | Confirmed | Unspecified |
| Postponed | Published | Postponed | Unspecified |
| Cancelled | Published | Cancelled | Unspecified |
| In Progress | Published | Unspecified | In progress |
| Completed | Published | Unspecified | Completed |

Unspecified marks a fact the prior status did not establish. The event details panel exposes those values for authorized review. Ordinary appointment entry continues to use one simple status. Advanced lifecycle changes lock the same event, require its expected version, check publishing/cancellation authority and atomically project a status for existing worker and widget clients. Drafts cannot be completed; cancelled events cannot be in progress or completed. A passed end time never writes completion. Cancellation changes scheduling, while archival removes an event from ordinary listings. Authorized event restoration uses the versioned edit flow. Existing service retention rules control permanent deletion.

Tasks have independent deadlines, owners/assignees and status. Overdue is derived from an incomplete task's deadline. A personal task is assigned to its creator. Completing a task does not mark a linked appointment complete.

## Generic records

The category fixes the independent-review requirement at creation. Direct publication follows Draft → Published. Reviewed publication follows Draft → Review → Published; an assigned reviewer can return a submission to Draft. Authors can archive published records and restore archived records to Draft. Draft text can be restored from a retained revision, creating a new version and audit entry. The current reviewer, authority, category and publication state do not change during text restoration. Every transition compares the expected version in the write transaction.

Current documents persist until an approved disposition process. Revision bodies expire under the organization's audit-retention period. Ordinary callers cannot permanently delete documents or rewrite audit/history. Historical appointments/tasks before cutover have a migration baseline only.
