## MODIFIED Requirements

### Requirement: Show a live native thread tab

The plugin SHALL offer a fixed OpenSpec tab only for a qualifying thread and present a compact accessible catalog for its current workspace.

#### Scenario: Conditional entry

- **WHEN** eligibility is pending, absent or unavailable
- **THEN** the tab stays hidden
- **AND** a positive result reveals one native OpenSpec thread tab

#### Scenario: Status in the panel

- **WHEN** the panel renders
- **THEN** it distinguishes loading and unavailable states from an initialized workspace with no supported documents
- **AND** when entries exist it loads the selected catalog view for that context, initially Current session

#### Scenario: Live initialization and removal

- **WHEN** the first marker appears or the last marker disappears while the thread is open
- **THEN** the tab appears or disappears on refresh without restarting BB, including after recovery from failed checks

#### Scenario: Switch context

- **WHEN** the user switches threads, projects or environments while a check is pending
- **THEN** the previous context's result cannot reveal the tab or supply status in the new context
