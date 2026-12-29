# Spec Delta

## ADDED Requirements

### Requirement: Configure global catalog preferences

The plugin SHALL offer global settings in BB for the initial view and sort and independent automatic attachment on agent edits and reviews. Saving settings SHALL affect subsequent actions across projects without editing workspace files or clearing session state.

#### Scenario: First use

- **WHEN** a reviewer opens OpenSpec settings in BB for the first time
- **THEN** Current session and Newest first are selected and both switches are on
- **AND** All specs and each other catalog order are available with readable labels

#### Scenario: Apply saved defaults

- **WHEN** a reviewer saves All specs and a different order and opens a fresh catalog
- **THEN** the new defaults apply without a plugin restart
- **AND** valid navigation choices saved for a thread and workspace still take precedence independently

#### Scenario: Incomplete or invalid preferences

- **WHEN** individual settings are missing or invalid
- **THEN** only those settings return to their first-use defaults

#### Scenario: Settings read failure

- **WHEN** BB cannot supply the settings
- **THEN** saved navigation and manual session actions remain usable with safe feedback and built-in navigation defaults where needed
- **AND** automatic attachments pause and a review stays in the draft with a retry option

## MODIFIED Requirements

### Requirement: Attribute confirmed agent edits

With agent edit attachment enabled, Current session SHALL automatically attach only supported documents with a verified new agent creation or edit in the same BB thread and primary workspace.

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

- **WHEN** the reviewer opens Current session with agent edit attachment enabled
- **THEN** a compact accessible message explains that automatic tracking can miss edits and points to manual attachment in All specs
- **AND** unavailable event history leaves confirmed membership and manual actions usable without exposing diagnostics

#### Scenario: Disable agent edit attachment

- **WHEN** the reviewer switches off automatic attachment on agent edits
- **THEN** Current session explains that it is off and points to manual attachment
- **AND** new edits create no membership or touches while existing members, manual actions and enabled review attachment remain available

#### Scenario: Resume agent edit attachment

- **WHEN** the reviewer switches agent edit attachment back on
- **THEN** new verified edits qualify again without backfilling edits from the disabled interval, even after delayed notifications

### Requirement: Attach on explicit review

With review attachment enabled, Current session SHALL include a specification or entire active change after successful Add to Chat and mark the exact reviewed document as touched.

#### Scenario: Review from All specs

- **WHEN** a reviewer adds feedback once or repeatedly on a document from All specs
- **THEN** the member appears once, with the reviewed path marked alongside any other confirmed touches
- **AND** sending or removing feedback leaves membership intact

#### Scenario: Cancel or fail

- **WHEN** the reviewer cancels or draft insertion fails
- **THEN** no review attachment or touch is created

#### Scenario: Attachment failure

- **WHEN** the session cannot save after draft insertion
- **THEN** the review stays in the draft and the viewer reports the separate failure with a recovery action

#### Scenario: Disable review attachment

- **WHEN** a reviewer confirms Add to Chat with review attachment off
- **THEN** the draft receives the review without an attachment error, new membership or a review touch
- **AND** existing membership and enabled agent edit attachment remain intact and turning review attachment back on affects future reviews only
