# Spec Delta

## MODIFIED Requirements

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
