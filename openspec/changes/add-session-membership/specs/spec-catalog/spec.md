## ADDED Requirements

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
