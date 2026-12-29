# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
