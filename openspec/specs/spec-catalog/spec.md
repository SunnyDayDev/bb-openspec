# spec-catalog Specification

## Purpose

Help reviewers inspect active changes and canonical specifications in the current BB worktree without opening documents.

## Requirements

### Requirement: Discover supported documents

The catalog SHALL use only metadata of supported regular files under the verified thread workspace's own `openspec/` directory, without reading contents or editing files.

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
- **AND** document rows offer no action to open or edit files

#### Scenario: Loading and empty workspaces

- **WHEN** the inventory is pending
- **THEN** the panel announces loading without showing another thread's documents
- **AND** a complete scan with no supported documents explains what belongs in the catalog

### Requirement: Navigate a catalog

The panel SHALL initially show the entire hierarchy in ascending name order.

#### Scenario: Open a fresh tree

- **WHEN** a reviewer mounts the panel again after collapsing groups
- **THEN** every group starts expanded and changes and specifications appear in name order regardless of modification times
