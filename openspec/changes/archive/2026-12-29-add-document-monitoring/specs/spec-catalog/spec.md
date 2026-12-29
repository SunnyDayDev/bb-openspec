## ADDED Requirements

### Requirement: Reconcile changed catalog entries

The visible catalog SHALL update affected entries from verified filesystem state without polling or repeatedly scanning unaffected branches.

#### Scenario: Reconcile a batch

- **WHEN** supported files or directories are created, edited, atomically replaced, renamed or deleted in a burst
- **THEN** affected names, ordering, timestamps and task counts reflect the resulting files and existing navigation remains usable
- **AND** unrelated changes and archives do not trigger document reads

#### Scenario: Recover missing notifications

- **WHEN** the watcher reports lost events or failure, or the reviewer explicitly refreshes or reopens the catalog
- **THEN** the panel rechecks the inventory and progress even if no individual event identified a changed file
- **AND** a failed refresh reports safe feedback and remains retryable
