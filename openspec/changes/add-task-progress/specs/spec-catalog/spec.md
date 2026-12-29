# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
