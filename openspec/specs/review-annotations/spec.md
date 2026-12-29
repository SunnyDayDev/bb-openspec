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
- **AND** feedback is reconciled against the verified revision before highlighting or adding to chat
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

### Requirement: Relocate pending feedback

The viewer SHALL retain the original quote and location and project a current range for unchanged, uniquely identifiable passages in the same scope.

#### Scenario: Shift a unique quote

- **WHEN** lines shift around a unique passage with local or draft feedback
- **THEN** the highlight and current one-based range follow it, including across formatting and line ending changes
- **AND** the draft preserves the original context and identifies the updated location

#### Scenario: Open a renamed document

- **WHEN** the reviewer opens a supported destination with the same verified file identity in this workspace
- **THEN** pending feedback follows it with the original relative path retained
- **AND** a copy or a different workspace cannot acquire feedback by content

### Requirement: Warn about outdated context

The viewer SHALL preserve pending input, identify outdated feedback visibly and allow handoff of the marked original without claiming a current match.

#### Scenario: Change or repeat a quote

- **WHEN** the quote changes, disappears or cannot be disambiguated in either revision
- **THEN** it loses its highlight and the reviewer sees a warning, the original quote, location and comment
- **AND** a complete matching draft entry is marked outdated with the original range

#### Scenario: Delete a document while preparing feedback

- **WHEN** the verified document disappears
- **THEN** its tab still offers refresh and shows pending feedback with a warning without rendering the old document
- **AND** the reviewer can append the original quote, relative path, range and optional comment explicitly marked outdated

#### Scenario: Withhold unsafe feedback

- **WHEN** verification fails or the draft conflicts during reconciliation
- **THEN** the draft remains intact, a safe warning is shown and an unverified workspace reveals no feedback

### Requirement: Preserve work across submission

The viewer SHALL distinguish pending submission from local acceptance without keeping a separate message history.

#### Scenario: Cancel or fail a submission

- **WHEN** BB starts submitting and temporarily clears the draft, then cancels or fails
- **THEN** the reviewer retains pending feedback and highlights and can retry without duplicating restored entries

#### Scenario: Accept a queued or immediate submission

- **WHEN** the current composer confirms local acceptance including queueing
- **THEN** submitted highlights clear while other local work and new draft entries survive
- **AND** returning a queued message to the draft restores its pending highlights

#### Scenario: Navigate during submission

- **WHEN** the reviewer switches scope during submission
- **THEN** no previous result clears another scope's feedback and pending work remains recoverable on verified return

### Requirement: Read draft feedback at a glance

New and updated reviews SHALL use one readable line per native marker, with visible original path and one-based line and column range, optional section, full labeled quote and optional labeled comment. The body SHALL omit object dumps and internal offsets. All context for the recipient SHALL be available without private lookups.

#### Scenario: Check an ordinary review

- **WHEN** a reviewer adds feedback with or without a comment
- **THEN** the line clearly separates location, section when present, quote and any comment without empty placeholders

#### Scenario: Read a changed location

- **WHEN** the verified viewer updates a relocated or outdated draft passage
- **THEN** the line keeps the original location and feedback and shows the current location for a unique match
- **AND** an ambiguous or missing passage shows an explicit outdated warning and no claimed current range

#### Scenario: Preserve literal content

- **WHEN** repeated words, Unicode, spaces, tabs, line breaks, delimiters or field labels appear in a selection or feedback
- **THEN** the reviewer can recover each exact passage and comment independently, including after editing or deleting a neighboring review

#### Scenario: Reopen earlier reviews

- **WHEN** BB restores a complete review from the previous object format alongside newer entries
- **THEN** it remains available in the original scope for editing, relocation and deletion
- **AND** updating one entry leaves unrelated draft content unchanged

#### Scenario: Lose a valid marker or body

- **WHEN** the marker is removed, its coordinates are malformed or the line is incomplete
- **THEN** the viewer leaves the remaining text alone and offers no review actions for that entry
- **AND** resolving a copied valid identifier supplies only a generic explanation

### Requirement: Separate review actions from the passage

The viewer SHALL group themed review actions with visible keyboard focus, text status and the checked book on chat preparation and confirmation.

#### Scenario: Prepare a review by keyboard

- **WHEN** a reviewer prepares selected text and enters a Unicode comment
- **THEN** the editor receives focus and retains the quote and exact comment while confirmation and cancellation remain reachable at narrow widths

#### Scenario: Leave host shortcuts alone

- **WHEN** a modified Escape or an input composition occurs in the editor
- **THEN** it does not cancel editing or discard content, while plain Escape still cancels and focuses the article
