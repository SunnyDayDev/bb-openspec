## MODIFIED Requirements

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

#### Scenario: Confirm monitoring before refresh

- **WHEN** monitoring starts and the thread still has the same verified project, host and primary workspace
- **THEN** the observed view rechecks its state and responds to subsequent relevant notifications
- **AND** notifications before confirmation cannot interrupt a read or refresh another context

#### Scenario: Leave during registration

- **WHEN** monitoring is cancelled before registration completes
- **THEN** any late subscription is released and its notifications have no effect

#### Scenario: Registration fails or the workspace changes

- **WHEN** startup fails or verification identifies a different project, host or workspace
- **THEN** the old registration cannot trigger further refreshes and any subscription it created is released
- **AND** a still observed view can recheck the current workspace without revealing diagnostics

#### Scenario: Native cleanup fails

- **WHEN** a native subscription reports an error during removal
- **THEN** its callbacks stay inactive, the error details remain on the host and a new registration can succeed
