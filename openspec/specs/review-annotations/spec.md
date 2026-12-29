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

### Requirement: Append visible review context

Add to Chat SHALL append a single review to the current verified thread draft on confirmation. All review data for the agent SHALL be visible inline. BB SHALL retain control of submission.

#### Scenario: Confirm a quote or comment

- **WHEN** a reviewer confirms with or without a comment
- **THEN** the draft gains an OpenSpec marker with a distinctive book icon and short quote plus visible relative path, one-based source range, starting section if present, full rendered quote and only the supplied comment if any
- **AND** existing text including selected text and whitespace, mentions and attachments remain intact without running tools or submitting

#### Scenario: Search or copy a marker

- **WHEN** someone searches mentions or sends a copied marker ID in any thread
- **THEN** search returns no review data and resolution supplies no private data, even for an original ID
- **AND** malformed marker identifiers fail visibly without exposing diagnostics

#### Scenario: Lose the destination

- **WHEN** the document or draft changes scope during confirmation, verification fails or the composer is submitting
- **THEN** no review is inserted into any draft and the original editor is available for retry on verified return

### Requirement: Reflect the current draft

The viewer SHALL derive pending chat highlights and indicators from complete entries in the matching draft and support individual updates without changing sent or queued messages.

#### Scenario: Restore or remove a draft entry

- **WHEN** BB restores a draft or the reviewer deletes a whole review line
- **THEN** only remaining matching entries appear on verified return, including after closing and reopening the document
- **AND** removing just the marker drops its highlight and leaves visible plain text, as explained before insertion

#### Scenario: Edit and delete independent reviews

- **WHEN** a reviewer changes a comment or deletes a review from the viewer among repeated quotes
- **THEN** only the selected entry changes and other text, mentions and attachments are preserved

#### Scenario: Conflicting edits

- **WHEN** a targeted entry is removed, duplicated with the same identifier or changed during editing
- **THEN** the viewer cannot overwrite that change or recreate the missing entry and reports the conflict safely
