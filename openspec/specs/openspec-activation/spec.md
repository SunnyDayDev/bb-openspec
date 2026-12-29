# openspec-activation Specification

## Purpose

Give BB reviewers an OpenSpec tab only for the current thread's qualifying workspace and keep its status current.

## Requirements

### Requirement: Recognize root markers

The plugin SHALL recognize OpenSpec by direct markers in the workspace's own `openspec/` directory, without requiring the CLI, parsing configuration or editing files.

#### Scenario: Any marker qualifies

- **WHEN** a regular `config.yaml` or `config.yml` file (even malformed), or a `specs/` or `changes/` directory exists there
- **THEN** the workspace qualifies even if that is its only marker

#### Scenario: A known directory cannot be listed

- **WHEN** a marker directory is confirmed but permission to list its children is denied
- **THEN** the workspace still qualifies without claiming that the directory is empty

#### Scenario: Unrelated or unsafe entries

- **WHEN** the workspace has only nested roots, installed tooling or skills, an empty `openspec/`, wrong entry types or symbolic links in place of the directory or markers
- **THEN** it does not qualify and linked targets are not searched

### Requirement: Resolve the thread workspace

The plugin SHALL independently verify the current thread's ready primary environment and use only its host and workspace root for activation.

#### Scenario: Separate worktrees

- **WHEN** a thread uses a worktree on a BB host
- **THEN** only that worktree determines eligibility, regardless of the main checkout and additional paths

#### Scenario: Missing or changing workspace

- **WHEN** the supplied context is invalid, mismatched, not ready or changes during detection
- **THEN** the plugin withholds activation and never substitutes another workspace or a caller-supplied path

#### Scenario: Access fails

- **WHEN** BB or the filesystem cannot establish eligibility
- **THEN** activation is unavailable and no path or internal error is displayed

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

### Requirement: Display English interface text

The plugin SHALL present English interface messages by default, fill missing translations from English and preserve embedded document text.

#### Scenario: Missing language

- **WHEN** a requested locale is invalid or its language is unsupported
- **THEN** the plugin falls back to English without changing Unicode names or OpenSpec keywords

#### Scenario: Incomplete resources

- **WHEN** an interface translation supplies a long label but omits another message
- **THEN** the full supplied label remains available and the missing message uses English, including plural forms and regional number formatting

### Requirement: Identify the OpenSpec tab

The fixed tab SHALL pair the OpenSpec name with the checked book used for review mentions.

#### Scenario: Scan the panel strip

- **WHEN** a qualifying tab is active or inactive in either BB theme
- **THEN** its book inherits the host size and color and the OpenSpec name remains available

#### Scenario: Render plugin branding independently

- **WHEN** BB uses the plugin mark without the app icon registry
- **THEN** the mark still shows the same checked book without a generic bolt
