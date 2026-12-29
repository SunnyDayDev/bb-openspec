## MODIFIED Requirements

### Requirement: Verify document access

The viewer SHALL read only the requested supported regular file under the current ready thread workspace and recheck access on return and while visible.

#### Scenario: Read a document

- **WHEN** a valid document tab becomes visible
- **THEN** it announces loading and shows the complete UTF-8 snapshot with a content revision, including large documents without a plugin size cutoff

#### Scenario: Invalid or stale identity

- **WHEN** persisted parameters are invalid, a path is unsupported or traverses a symbolic link, or the thread or workspace differs before or during a read
- **THEN** the viewer withholds content and cannot substitute another document or a late result

#### Scenario: Document disappears or cannot be read

- **WHEN** a recheck confirms the file or a parent has disappeared
- **THEN** only that tab replaces its contents with explicit missing document feedback and offers retry
- **AND** it recovers when the same document becomes readable again

#### Scenario: Temporary failure

- **WHEN** a temporary file read fails within the same verified scope
- **THEN** the viewer marks an existing snapshot as stale until successful retry or refresh, or shows unavailability if none exists
- **AND** unsafe paths or failed workspace verification withhold all content and errors omit private details

## ADDED Requirements

### Requirement: Refresh visible documents on demand

The viewer SHALL refresh a visible document on affected notifications, reported event loss, entry or manual retry, without polling.

#### Scenario: Follow a save

- **WHEN** a visible document or its parent is replaced
- **THEN** the tab reads the current verified revision and retains the reading position where possible without rereading unaffected siblings

#### Scenario: Superseded or hidden read

- **WHEN** another relevant notification arrives during a read or a reviewer leaves the tab
- **THEN** obsolete work is cancelled and a late response cannot replace the current document

#### Scenario: Watcher unavailable

- **WHEN** monitoring is unavailable
- **THEN** reopening the viewer and keyboard-accessible manual refresh still request current content
