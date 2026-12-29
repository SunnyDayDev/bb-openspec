## ADDED Requirements

### Requirement: Monitor the current workspace

The plugin SHALL use native host notifications while the thread context is observed, without recurring filesystem checks even for unsupported projects.

#### Scenario: Initialize and remove

- **WHEN** a burst creates or removes the OpenSpec root or its markers
- **THEN** the tab follows the confirmed final state without indexing unrelated paths or archived changes

#### Scenario: Leave a context

- **WHEN** the last observer leaves, the context is retired or the plugin stops
- **THEN** monitoring for that context stops and delayed notifications cannot affect another workspace

#### Scenario: Monitoring unavailable

- **WHEN** monitoring fails to start or stops delivering reliably
- **THEN** the plugin still checks eligibility on entry and lets reviewers refresh an open panel manually without exposing diagnostics
