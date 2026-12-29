## ADDED Requirements

### Requirement: Reconcile saved attachments

The plugin SHALL reconcile saved members and exact touches on complete catalog refresh in the verified workspace without inferring authorship from filesystem changes.

#### Scenario: Remove missing documents and archived changes

- **WHEN** a refresh confirms a deleted specification, an archived or empty change, or a missing touched document
- **THEN** the missing members and markers disappear from saved state even if the whole inventory is empty
- **AND** an attached change with surviving documents includes new siblings without marking them touched, and recreating a removed path cannot revive its earlier state

#### Scenario: Incomplete evidence

- **WHEN** the inventory is partial, unavailable or from a superseded workspace
- **THEN** missing entries in that result cannot erase saved membership

#### Scenario: Follow verified renames

- **WHEN** a canonical file, active change directory or touched document within that change moves to a uniquely verified supported location of the same kind
- **THEN** the attachment and surviving touch markers follow the move without duplicate entries

#### Scenario: Copies and uncertain moves

- **WHEN** another path has matching contents or a move cannot be established uniquely
- **THEN** that path gains no attachment or touch from the original, and an original still present keeps its state

### Requirement: Clear current session

Current session SHALL offer an accessible Clear session action for a populated session that removes all its attachments and touches while preserving workspace files, draft mentions, navigation and other sessions.

#### Scenario: Clear from a filtered view

- **WHEN** the reviewer clears Current session by keyboard or pointer while search hides some members
- **THEN** the entire session becomes empty and All specs shows the cleared membership with search preserved

#### Scenario: Reject stale or unsuccessful clear

- **WHEN** the workspace no longer matches or saving fails
- **THEN** the action cannot report success and the reviewer can retry after safe failure feedback

#### Scenario: Dismiss replayed edits

- **WHEN** earlier confirmed edits are pending or replayed after detach or clear, including after reopening and intervening edits
- **THEN** dismissed attachments and touches stay absent
- **AND** a fresh manual attachment or confirmed edit can add a member again without restoring previous touches

### Requirement: Retire deleted thread sessions

The plugin SHALL discard saved attachment and replay state for every workspace of a deleted BB thread.

#### Scenario: Delete a thread

- **WHEN** BB deletes a thread even with a session write pending
- **THEN** its sessions are retired without affecting other threads or workspace files

#### Scenario: Archive a thread

- **WHEN** BB archives a thread and the reviewer later returns
- **THEN** its saved session remains available
