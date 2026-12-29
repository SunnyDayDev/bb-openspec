# Spec Delta

## ADDED Requirements

### Requirement: Attribute confirmed agent edits

Current session SHALL automatically attach only supported documents with a verified new agent creation or edit in the same BB thread and primary workspace.

#### Scenario: Confirm an addition or update

- **WHEN** BB confirms a new successful creation or update during tracking, even on an already dirty file
- **THEN** the session adds the verified specification or whole active change and marks just the edited documents, using the destination for a move
- **AND** an open panel updates without a manual action

#### Scenario: Insufficient evidence

- **WHEN** only pre-existing changes, reads, shell output, diffs, watcher notifications, deletions, unconfirmed edits or another thread's activity are available
- **THEN** no document joins automatically
- **AND** unsupported, missing, unsafe and out-of-workspace targets never qualify

#### Scenario: History boundaries

- **WHEN** tracking starts, a thread inherits history from a fork, history is rewritten or the workspace changes during tracking
- **THEN** old, inherited and unverifiable events cannot add documents or restore dismissed touches
- **AND** new confirmed edits after tracking resumes can still qualify

#### Scenario: Partial coverage

- **WHEN** the reviewer opens Current session
- **THEN** a compact accessible message explains that automatic tracking can miss edits and points to manual attachment in All specs
- **AND** unavailable event history leaves confirmed membership and manual actions usable without exposing diagnostics

### Requirement: Restore current session

The plugin SHALL restore saved manual attachments, exact confirmed touches and detach decisions for the same thread, environment, host and root across panel close, thread switches and BB restart.

#### Scenario: Resume tracking

- **WHEN** a reviewer returns after new confirmed edits during uninterrupted tracking, including after missed notifications
- **THEN** the session includes those edits once alongside earlier members
- **AND** commits, reverts, messages and restarts do not clear saved membership

#### Scenario: Respect dismissal

- **WHEN** a reviewer detaches a member and BB repeats a notification or reopens the thread
- **THEN** earlier edits stay dismissed, including events pending at detach time
- **AND** only subsequent confirmed edits or manual attachment can add that member again

#### Scenario: Unavailable persistence

- **WHEN** saved membership cannot be safely read or an update cannot be saved
- **THEN** the panel provides safe failure feedback, leaves All specs accessible and permits retry without claiming an unsaved change
