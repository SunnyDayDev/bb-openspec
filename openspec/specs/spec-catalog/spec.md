# spec-catalog Specification

## Purpose

Help reviewers inspect active changes and canonical specifications in the current BB worktree without opening documents.

## Requirements

### Requirement: Discover supported documents

The catalog SHALL discover documents using only metadata of supported regular files under the verified thread workspace's own `openspec/` directory, without editing files. After discovery only verified active Tasks files may be read for progress.

#### Scenario: Supported paths and incomplete changes

- **WHEN** a workspace contains `specs/**/spec.md`, `changes/*/{proposal,design,tasks}.md` or `changes/*/specs/**/spec.md` under that directory
- **THEN** each supported file has its own workspace-relative identity even when a change contains just one document

#### Scenario: Unrelated or unsafe paths

- **WHEN** entries include `changes/archive/`, configuration, other files, nested projects, traversal paths or symbolic links at any level
- **THEN** those entries and linked targets are excluded

#### Scenario: Wrong or changing workspace

- **WHEN** a request supplies a path, lacks a matching ready thread environment, or the workspace changes during discovery
- **THEN** no document from that request is displayed and no other root is substituted

#### Scenario: Incomplete scan

- **WHEN** a branch cannot be listed, metadata fails or a listing is truncated
- **THEN** the panel keeps verified results and warns of an incomplete catalog even if no documents were found
- **AND** if the whole request fails the panel reports unavailability without exposing paths or internal diagnostics

### Requirement: Group documents by origin

The catalog SHALL separate Changes from Specifications and use the latest modification time of each change's supported documents as its modification time.

#### Scenario: Change structure and timestamps

- **WHEN** active changes have documents with different modification times
- **THEN** each change shows its available Proposal, Design, Tasks and Specs in that order with only its own deltas under Specs
- **AND** unrelated files do not affect its modification time

#### Scenario: Repeated capability names

- **WHEN** canonical and delta specifications share a leaf name in different directories
- **THEN** their full capability paths remain distinct within their respective groups

### Requirement: Browse All specs

The native panel SHALL provide a compact accessible All specs hierarchy with collapsible groups, distinct document icons and full names in tooltips.

#### Scenario: Inspect and collapse

- **WHEN** reviewers browse available documents
- **THEN** they can toggle individual groups with the keyboard and collapse all levels at once
- **AND** document rows open their read-only viewer by keyboard or pointer without offering edits

#### Scenario: Loading and empty workspaces

- **WHEN** the inventory is pending
- **THEN** the panel announces loading without showing another thread's documents
- **AND** a complete scan with no supported documents explains what belongs in the catalog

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

### Requirement: Navigate a catalog

The panel SHALL let reviewers order changes, canonical specifications and each change's deltas by date or name in either direction, keeping artifact roles in their fixed order.

#### Scenario: Open a fresh tree

- **WHEN** a reviewer first visits a catalog
- **THEN** groups start expanded with the default view and sort, falling back to All specs if the preferred view is unavailable and newest first by default

#### Scenario: Choose an order

- **WHEN** a reviewer selects newest first, oldest first, name A–Z or name Z–A by keyboard or pointer
- **THEN** each collection follows that order by modification time or full name without losing group state

#### Scenario: Missing and tied dates

- **WHEN** dates are missing or equal
- **THEN** both date orders put undated entries last and break ties by ascending name
- **AND** a change with any dated document uses its latest known date

### Requirement: Search catalog names

The panel SHALL provide case-insensitive Unicode substring search within the active view, using only change names, full capability names and document names.

#### Scenario: Matching branches

- **WHEN** a reviewer enters a query
- **THEN** a matching change keeps its complete contents and other matches keep only matching rows and their ancestors
- **AND** results expand automatically in the selected order, preserving each change's full modification time

#### Scenario: Empty result and clearing

- **WHEN** no names match
- **THEN** the panel announces no matches and leaves the search available
- **AND** clearing the query or entering only whitespace restores the original expansion even after toggling search results

### Requirement: Remember navigation within a workspace

The plugin SHALL restore the chosen view, sort and collapsed groups for the same thread and workspace across tab changes and restarts.

#### Scenario: Return to the catalog

- **WHEN** a reviewer reopens the catalog after changing navigation
- **THEN** the latest saved choices return without the search text or temporary search expansion
- **AND** using All specs as a fallback does not overwrite the preferred view

#### Scenario: Separate contexts

- **WHEN** a thread, environment, host or workspace root changes
- **THEN** the new context cannot inherit the earlier choices or accept a stale write from the earlier context

#### Scenario: Invalid or unavailable storage

- **WHEN** navigation fields are invalid
- **THEN** those fields fall back independently while valid choices survive
- **AND** a failed read or write leaves navigation usable with a generic warning and no private diagnostics

### Requirement: Show change progress

The catalog SHALL show the same whole percentage as the reader on each change and completed and total counts beside Tasks in both All specs and Current session whenever the view is available. Progress SHALL remain read-only.

#### Scenario: Inspect a change in a catalog view

- **WHEN** a listed change has a readable checklist with tasks
- **THEN** its change row retains the percentage even when collapsed or filtered to a matching sibling
- **AND** the Tasks row shows the counts without transferring checklist text to the catalog or affecting search or navigation

#### Scenario: Missing, empty or unreadable checklist

- **WHEN** Tasks is absent, empty, unsafe, unreadable or cannot be parsed
- **THEN** the catalog omits progress for that change without hiding verified entries or revealing diagnostics
- **AND** another change's progress remains independent

#### Scenario: Refresh progress after saves

- **WHEN** a checklist changes, disappears or becomes readable again
- **THEN** the next visible catalog refresh reflects the verified result in the current workspace, retaining search and disclosure choices
- **AND** no counts from a previous workspace are reused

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

### Requirement: Scope current session membership

The catalog SHALL maintain a separate set of canonical specifications and active changes per BB thread and verified workspace for the running plugin.

#### Scenario: Attach a canonical specification

- **WHEN** a canonical specification joins the session
- **THEN** only that exact relative path joins, even if a delta or another specification has the same leaf name

#### Scenario: Include the whole change

- **WHEN** a change joins the session through any supported document
- **THEN** the session includes all its currently listed artifacts and deltas, including new siblings after refresh
- **AND** other changes stay outside the session unless independently attached

#### Scenario: Distinguish touched documents

- **WHEN** manual attachment and confirmed touches overlap or repeat
- **THEN** each member appears once and Current session visibly and accessibly marks only exact touched documents
- **AND** manual attachment alone, opening a document and catalog refresh never mark a document as touched

#### Scenario: Detach and resume

- **WHEN** a reviewer detaches a member
- **THEN** its membership and touch markers disappear together without affecting other members or workspace files
- **AND** a later confirmed touch can add it again with only the new touches marked

#### Scenario: Switch contexts

- **WHEN** the thread, environment, host or workspace root changes
- **THEN** the new context cannot inherit attachments or accept updates for the old scope

### Requirement: Manage the session from All specs

All specs SHALL offer keyboard and pointer controls to attach and detach each canonical specification and each whole active change, indicating existing membership separately from opening or expanding a row.

#### Scenario: Manage a filtered group

- **WHEN** a reviewer attaches a change from filtered results
- **THEN** its control indicates attachment even when collapsed and supports detaching the whole change
- **AND** clearing the filter reveals all its documents without individual attachment controls on siblings

#### Scenario: Reject invalid or failed actions

- **WHEN** attachment targets an unsupported or unverified file or a request fails
- **THEN** the panel never claims unconfirmed success and reports failure without private diagnostics
- **AND** the reviewer can retry and browse All specs

### Requirement: Switch catalog views

The native catalog SHALL offer Current session by default and All specs in one panel with shared search and sorting, respecting the saved view.

#### Scenario: Empty session with available documents

- **WHEN** the catalog contains documents but the session has no listed members
- **THEN** the panel explains the empty session and offers a direct action to browse All specs
- **AND** opening a document there leaves the session empty

#### Scenario: Switch with search and ordering

- **WHEN** the reviewer switches views with a query and sort selected
- **THEN** the shared tree keeps those choices and searches only the selected view
- **AND** no matches in a populated view remain distinct from an empty session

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

### Requirement: Distinguish catalog controls

The catalog SHALL use recognizable icons and visibly focusable themed controls for browsing and membership.

#### Scenario: Identify actions

- **WHEN** a reviewer browses a mixed tree
- **THEN** canonical specifications show the OpenSpec book, artifacts retain distinct glyphs and refresh and collapse have distinct icons and named tooltips

#### Scenario: Narrow catalog

- **WHEN** the panel is narrow or names are long
- **THEN** view controls can wrap, the selected view has a non-color cue and search, sort and membership remain keyboard accessible with full accessible names
