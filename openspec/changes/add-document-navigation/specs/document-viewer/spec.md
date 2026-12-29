# Spec Delta

## MODIFIED Requirements

### Requirement: Render inert Markdown

The viewer SHALL display selectable read-only Markdown without loading resources, executing markup or modifying workspace files.

#### Scenario: Review structured text

- **WHEN** a document contains headings, Unicode, tables, lists, task lists, code or inline formatting
- **THEN** it preserves those structures and task states without editable controls

#### Scenario: Untrusted or unusual syntax

- **WHEN** the document contains HTML, links, images or unrecognized syntax
- **THEN** markup and unknown syntax remain inert, links and images provide readable text without automatic navigation or resource requests
- **AND** if Markdown processing fails the document remains readable as plain text

## ADDED Requirements

### Requirement: Navigate sections

The viewer SHALL offer keyboard-accessible outline jumps and individual and collective folding of document sections.

#### Scenario: Jump through folded sections

- **WHEN** the reviewer folds a section or all sections and chooses a nested heading in the outline
- **THEN** the destination and its ancestors expand, the heading receives focus and unrelated folds remain until expanded individually or together

#### Scenario: Distinguish headings

- **WHEN** titles repeat or heading examples occur inside quotes or code
- **THEN** the outline targets each real document heading separately in order and excludes examples

### Requirement: Find rendered text

The viewer SHALL offer local case-insensitive literal search with highlighted results and wrapped previous and next navigation.

#### Scenario: Find through formatting and folds

- **WHEN** the reviewer invokes Cmd+F or Ctrl+F inside the viewer and searches for a phrase
- **THEN** matches include text across inline formatting, the active result is revealed and the current and total counts are announced
- **AND** Enter and Shift+Enter move forward and backward without losing search focus or source mapping

#### Scenario: Absent matches and shortcut boundaries

- **WHEN** the query has no matches, is cleared or the reviewer dismisses find
- **THEN** no stale highlights remain and a nonempty miss reports no matches
- **AND** shortcuts outside the viewer and unrelated key combinations keep their native behavior

### Requirement: Follow internal references

The viewer SHALL follow explicit inline Markdown links only within the current verified OpenSpec scope.

#### Scenario: Reveal an anchor

- **WHEN** the reviewer activates a heading fragment in the current document
- **THEN** the viewer reveals and focuses the matching heading, distinguishing repeated slugs by numeric suffix

#### Scenario: Open a relative document

- **WHEN** a relative destination resolves to another supported document with an optional heading fragment
- **THEN** it uses the same native tab identity as the catalog and reveals the requested heading after successful access

#### Scenario: Reject invalid or unavailable targets

- **WHEN** a destination uses a protocol, absolute path, malformed encoding, traversal outside OpenSpec or unsupported file
- **THEN** navigation is refused without accessing the target and the reviewer receives feedback
- **AND** missing headings, declined opens and inaccessible documents give safe feedback without private diagnostics

### Requirement: Keep the reading position

The viewer SHALL remember reading position independently per open document in its thread workspace.

#### Scenario: Return and close

- **WHEN** the reviewer switches tabs and returns to a verified document
- **THEN** the tab restores its position without sharing it with another context and closing the tab clears it

#### Scenario: Reconcile changed content

- **WHEN** earlier content changes or the document shrinks
- **THEN** the viewer retains nearby surviving content where possible and otherwise clamps the position to the available range
