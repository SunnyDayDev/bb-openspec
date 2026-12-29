# document-viewer Specification

## Purpose

Let reviewers read a verified OpenSpec document in BB and identify selected passages in its original source.

## Requirements

### Requirement: Open native document tabs

The plugin SHALL open one closable native BB tab per supported file in a thread workspace while keeping the fixed catalog accessible.

#### Scenario: Open and return

- **WHEN** a reviewer opens a document again
- **THEN** BB focuses the existing instance or opens it again after closure
- **AND** different files and workspaces have distinct identities with change or specification context in the title

#### Scenario: Choose a document from the launcher

- **WHEN** a reviewer invokes the document launcher in a qualifying workspace
- **THEN** it brings up the catalog to choose a file and is hidden when the workspace does not qualify

#### Scenario: Opening fails

- **WHEN** BB declines the open request
- **THEN** the catalog remains usable and reports the failure without private diagnostics

### Requirement: Verify document access

The viewer SHALL read only the requested supported regular file under the current ready thread workspace and recheck access on return and while visible.

#### Scenario: Read a document

- **WHEN** a valid document tab becomes visible
- **THEN** it announces loading and shows the complete UTF-8 snapshot with a content revision, including large documents without a plugin size cutoff

#### Scenario: Invalid or stale identity

- **WHEN** persisted parameters are invalid, a path is unsupported or traverses a symbolic link, or the thread or workspace differs before or during a read
- **THEN** the viewer withholds content and cannot substitute another document or a late result

#### Scenario: Document disappears or cannot be read

- **WHEN** the file or OpenSpec root disappears or access fails
- **THEN** on recheck only that tab replaces its contents with a generic unavailable message
- **AND** it recovers when the same document becomes readable again

### Requirement: Render inert Markdown

The viewer SHALL display selectable read-only Markdown without loading resources, executing markup or modifying workspace files.

#### Scenario: Review structured text

- **WHEN** a document contains headings, Unicode, tables, lists, task lists, code or inline formatting
- **THEN** it preserves those structures and task states without editable controls

#### Scenario: Untrusted or unusual syntax

- **WHEN** the document contains HTML, links, images or unrecognized syntax
- **THEN** markup and unknown syntax remain inert, links and images provide readable text without navigation or resource requests
- **AND** if Markdown processing fails the document remains readable as plain text

### Requirement: Locate rendered selections

The viewer SHALL resolve a nonempty selection to its rendered quote, original Markdown range, starting section if present and content revision. Lines and UTF-16 columns are one-based with an exclusive end.

#### Scenario: Repeated and formatted passages

- **WHEN** the reviewer selects part of a repeated phrase, formatted passage, list, table or code block
- **THEN** the location refers to that exact occurrence and shows the source coordinates

#### Scenario: Multiline and Unicode selections

- **WHEN** a selection spans lines, blocks or inline boundaries with Unicode or CRLF
- **THEN** both endpoints refer to the original source, including hidden Markdown between them, with each CRLF counted as one line break

#### Scenario: Unresolvable or expired selection

- **WHEN** the selection is empty, crosses tabs, cannot be mapped reliably or its snapshot is replaced
- **THEN** the viewer clears the location without guessing from matching text
