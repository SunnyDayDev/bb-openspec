# review-annotations Specification

## Purpose

Let reviewers prepare unsent quotes and optional comments in the context of a verified OpenSpec document.

## Requirements

### Requirement: Bind feedback to a passage

Each annotation SHALL have a stable unique identity, a thread, environment, workspace scope, relative path, original source range, starting section if present, rendered quote, content revision and optional comment.

#### Scenario: Review repeated passages

- **WHEN** a reviewer annotates identical text repeatedly in one file or in different files
- **THEN** each annotation remains independent and changing its comment preserves its identity and exact source coordinates

#### Scenario: Reject invalid selections

- **WHEN** the selection is blank, unmappable, outside the verified article or on a stale snapshot
- **THEN** it cannot start an annotation

### Requirement: Prepare feedback from a selection

The viewer SHALL provide keyboard-accessible Copy and OpenSpec-branded Add to Chat preparation for a selected passage without submitting messages or editing documents.

#### Scenario: Copy a quote

- **WHEN** the reviewer chooses Copy
- **THEN** only the rendered quote goes to the clipboard and the viewer reports success

#### Scenario: Clipboard unavailable

- **WHEN** copying fails
- **THEN** the viewer reports a safe failure and allows retry

#### Scenario: Prepare a task quote

- **WHEN** the reviewer opens Add to Chat for a selected task
- **THEN** the editor keeps the quote through focus changes, accepts an optional comment and allows a quote alone
- **AND** when chat is unavailable it explains the local scope and offers no submission action

#### Scenario: Insertion fails

- **WHEN** an available insertion action fails
- **THEN** the editor reports failure without diagnostics and retains the quote and entered comment for retry

### Requirement: Manage local annotations

The viewer SHALL mark unsent passages and support individual edits, cancellation and deletion locally in the open document without a persistent or batch delivery queue.

#### Scenario: Manage feedback in context

- **WHEN** the reviewer keeps multiple local annotations including overlapping passages
- **THEN** highlights and indicators identify the unsent fragments while preserving selection mapping and find
- **AND** editing or deleting one leaves the others intact

#### Scenario: Select across folded content

- **WHEN** a reviewer prepares a quote across a folded section and expands it
- **THEN** the highlight during preparation and after local confirmation covers only the originally visible quote

#### Scenario: Cancel preparation or edits

- **WHEN** the reviewer cancels or uses Escape in the editor
- **THEN** new input is discarded, any previous annotation remains unchanged and focus returns to the article

#### Scenario: Change context

- **WHEN** the reviewer switches files, threads or workspaces
- **THEN** each open document retains its own local feedback on verified return
- **AND** another revision labels earlier feedback, omits its highlights and prevents insertion against the new text
- **AND** closing the document or reloading BB clears local feedback
