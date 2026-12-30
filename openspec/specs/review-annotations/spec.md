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

#### Scenario: Add a comment later

- **WHEN** the reviewer opens a quote-only review from its highlighted passage or draft pill
- **THEN** the editor opens with an empty comment field
- **AND** saving a comment updates the same review and its previews without duplicating the quote

#### Scenario: Clear a comment without deleting the quote

- **WHEN** the reviewer clears the field or leaves only whitespace and chooses Save
- **THEN** the comment disappears while the review identity, full quote, source context, any draft pill and any valid highlight remain
- **AND** cancelling instead preserves the previous comment and choosing Delete removes the entire review

### Requirement: Prepare feedback from a selection

The viewer SHALL provide keyboard-accessible Copy and OpenSpec-branded Add to Chat preparation beside a selected passage without submitting messages or editing documents.

#### Scenario: Copy a quote

- **WHEN** the reviewer chooses Copy
- **THEN** only the rendered quote goes to the clipboard and the viewer reports success

#### Scenario: Clipboard unavailable

- **WHEN** copying fails
- **THEN** the viewer reports a safe failure and allows retry

#### Scenario: Prepare a task quote

- **WHEN** the reviewer opens Add to Chat for a selected task
- **THEN** a focused editor opens next to the selection and keeps the quote highlighted through focus changes
- **AND** it offers Add and Cancel with a matching chat, or explains the local scope and offers Keep locally and Cancel without a matching chat

#### Scenario: Collect quotes for one question

- **WHEN** the reviewer opens Add to chat for a valid selection with an available draft
- **THEN** the field identifies the comment as optional and Add is enabled immediately without typing
- **AND** confirming several selections with empty or whitespace-only input produces one independent pill per quote and leaves the draft available for a common question

#### Scenario: Insertion fails

- **WHEN** an available insertion action fails
- **THEN** the editor reports failure without diagnostics and retains the quote and entered comment for retry

#### Scenario: Reach the selection menu

- **WHEN** the reviewer finishes selecting a valid passage
- **THEN** Copy and Add to chat appear beside the selection without shifting document content
- **AND** clearing the selection before opening the editor or losing its verified revision dismisses the actions

#### Scenario: Keep an unsent local note

- **WHEN** the matching composer is unavailable and the reviewer confirms Keep locally with or without a comment
- **THEN** the note remains editable in the open document with no draft mutation or automatic submission

### Requirement: Manage local annotations

The viewer SHALL mark unsent passages and support individual edits beside the passage, cancellation and deletion locally in the open document without a persistent or batch delivery queue.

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

Add to chat SHALL append one inspectable OpenSpec pill to the verified thread draft on confirmation. The reviewer SHALL be able to inspect the full agent context before sending. BB SHALL retain control of submission.

#### Scenario: Confirm a quote or comment

- **WHEN** a reviewer confirms a selected quote with or without a comment
- **THEN** only a book pill with a shortened quote represents the review in the draft, with no adjacent review line
- **AND** existing text including selected text and whitespace, mentions and attachments remain intact without running tools or submitting
- **AND** before confirmation the reviewer can see that copying the pill shares all its context

#### Scenario: Send complete context

- **WHEN** the reviewer sends a valid new pill through BB
- **THEN** the agent receives its original relative path, one-based line and column range with exclusive end, starting section if present, full rendered quote, exact comment if supplied and any recorded relocation or outdated warning
- **AND** a quote-only review contributes no empty comment field or invented instructions
- **AND** the handoff requires no access to the source file or separate private comment record

#### Scenario: Search or copy a marker

- **WHEN** someone searches mentions or submits a copied legacy marker ID
- **THEN** search returns no review data and the legacy ID resolves only to a generic explanation
- **AND** a complete new pill supplies only the context it carries and cannot retrieve additional private data

#### Scenario: Reject unusable context

- **WHEN** a review cannot fit intact or contains malformed or unsupported context
- **THEN** the failing operation reports a safe error without truncating the review, exposing diagnostics or supplying invented context
- **AND** failed insertion or editing leaves the draft unchanged and retains recoverable input, and failed resolution blocks sending that invalid review

#### Scenario: Lose the destination

- **WHEN** the document or draft changes scope during confirmation, verification fails or the composer is submitting
- **THEN** no review is inserted into any draft and the original editor is available for retry on verified return

### Requirement: Reflect the current draft

The viewer SHALL derive pending chat highlights and indicators from complete entries in the matching draft and support individual updates without changing sent or queued messages.

#### Scenario: Restore or remove a draft entry

- **WHEN** BB restores a draft or the reviewer deletes a pill or a whole legacy review line
- **THEN** only remaining matching entries appear on verified return, including after closing and reopening the document
- **AND** removing just a legacy marker drops its highlight and leaves visible plain text, with a warning about the remaining text

#### Scenario: Edit and delete independent reviews

- **WHEN** a reviewer changes a comment or deletes a review from the viewer among repeated quotes
- **THEN** only the selected entry changes and other text, mentions and attachments are preserved
- **AND** deleting a new pill leaves no residual review body or matching highlight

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

New reviews and explicitly saved edits SHALL use a compact pill. Its preview SHALL distinguish the source location, optional section, full quote and optional comment without exposing internal offsets or serialized data. The viewer SHALL preserve complete earlier entries until deliberately edited or removed.

#### Scenario: Check an ordinary review

- **WHEN** the reviewer inspects a new pill containing a long or multiline quote
- **THEN** only its label is shortened and the complete quote, any comment and source details remain accessible without empty placeholders

#### Scenario: Read a changed location

- **WHEN** the verified viewer updates a relocated or outdated draft passage
- **THEN** the entry keeps the original location and feedback and shows the current location for a unique match
- **AND** an ambiguous or missing passage shows an explicit outdated warning on the pill or legacy line and no claimed current range

#### Scenario: Preserve literal content

- **WHEN** repeated words, Unicode, spaces, tabs, line breaks, delimiters or field labels appear in a selection or feedback
- **THEN** the reviewer can recover each exact passage and comment independently, including after editing or deleting a neighboring review

#### Scenario: Reopen earlier reviews

- **WHEN** BB restores complete earlier object or readable line reviews alongside new pills
- **THEN** the earlier entries remain available in the original scope for inspection, relocation, editing, deletion and submission, including quote-only reviews
- **AND** restoration and location updates preserve the legacy visible body, while explicitly saving an edit, including clearing a comment, converts only the selected entry into a pill

#### Scenario: Lose a valid marker or body

- **WHEN** the legacy marker is removed, its coordinates are malformed or the line is incomplete
- **THEN** the viewer leaves remaining text alone and offers no review actions for that entry
- **AND** resolving a copied valid legacy identifier supplies only a generic explanation

### Requirement: Separate review actions from the passage

The viewer SHALL group themed review actions with visible keyboard focus, text status and the checked book on chat preparation and confirmation, keeping the editor beside the invocation point when space permits.

#### Scenario: Prepare a review by keyboard

- **WHEN** a reviewer presses Alt+Enter on selected text and enters a Unicode comment
- **THEN** the same editor as Add to chat opens beside the selection with input focus and retains the quote and exact comment
- **AND** confirmation and cancellation remain reachable at narrow widths

#### Scenario: Leave host shortcuts alone

- **WHEN** a modified Escape or an input composition occurs in the editor
- **THEN** it does not cancel editing or discard content
- **AND** plain Escape cancels and returns focus to the article for document actions or the owning pill or composer for draft actions

#### Scenario: Fit the editor to the viewport

- **WHEN** a selection spans multiple lines, approaches a viewport edge or moves during scrolling or resizing
- **THEN** the editor follows the visible anchor and adjusts placement to keep controls reachable
- **AND** if the anchor disappears or space is insufficient, the input stays recoverable without attaching it to unrelated text

#### Scenario: Confirm by keyboard

- **WHEN** the reviewer uses Shift+Enter and then plain Enter with valid text on a desktop keyboard
- **THEN** Shift+Enter inserts a newline and plain Enter confirms once without sending a BB message
- **AND** composition and touch keyboard Return never accidentally confirm the comment

#### Scenario: Dictate when available

- **WHEN** BB offers voice input in the editor
- **THEN** the reviewer can dictate into the same field and edit the result before confirmation
- **AND** without voice input the reviewer can still type, cancel and confirm normally

### Requirement: Inspect and choose marked comments

The viewer SHALL preview all unsent reviews covering the indicated text and let the reviewer edit one specific review. Preview and edit actions SHALL be accessible without hovering.

#### Scenario: Inspect a single passage

- **WHEN** a reviewer hovers over a marked passage or focuses its review control
- **THEN** a read-only preview beside it shows the quote and any supplied comment without taking focus or reserving space for an absent comment
- **AND** leaving or dismissing it closes the preview without changing feedback

#### Scenario: Edit from the passage

- **WHEN** a reviewer activates text covered by one review
- **THEN** an editor beside the activated text shows the optional comment field with Delete, Cancel and Save
- **AND** saving updates that comment in its local note or matching draft without adding a second review

#### Scenario: Inspect and choose overlapping comments

- **WHEN** a reviewer hovers over text shared by several reviews, including identical selections and quote-only entries
- **THEN** one preview shows every covering review once in a stable order, identifying entries without comments by their quotes
- **AND** activating that text opens a chooser in the same order and only choosing an entry opens its editor
- **AND** cancelling the choice leaves every entry intact

#### Scenario: Hit only part of an overlap

- **WHEN** the reviewer points at a segment outside the shared part, including across formatting or search highlights
- **THEN** only reviews covering that segment participate and an unmarked segment shows no preview

#### Scenario: Select through a highlight

- **WHEN** a reviewer drags across marked text or activates a link or disclosure there
- **THEN** the selection or navigation completes without opening a comment editor

### Requirement: Operate a pending review from its pill

A pending OpenSpec pill SHALL identify one review and offer preview, editing and deletion in the owning BB draft even when the source document is closed.

#### Scenario: Preview a pill

- **WHEN** the reviewer hovers over or focuses a pending pill
- **THEN** the preview beside the pill shows its quote and any supplied comment with the complete source context available for inspection
- **AND** a quote-only pill shows no empty comment block or placeholder
- **AND** the corresponding visible, verified passage is emphasized while previewing

#### Scenario: Edit a pill directly

- **WHEN** the reviewer activates a pending pill, even among identical labels or overlapping comments or with the document closed
- **THEN** its own prefilled editor opens beside that pill without a chooser and offers Delete, Cancel and Save
- **AND** Save updates only that pill and its matching preview, Cancel restores focus to the pill or composer without modifying the draft and Delete removes only that entry

#### Scenario: Lose the owning composer

- **WHEN** the original draft becomes unavailable, changes scope or starts submitting during a pill edit
- **THEN** the editor cannot update a different or submitting draft and reports the failed action safely
- **AND** any retained input is available only in the original context

#### Scenario: Leave other surfaces alone

- **WHEN** a reviewer activates another plugin's pill or views sent or queued content
- **THEN** OpenSpec offers no draft mutation for that item and does not intercept unrelated actions

### Requirement: Copy independent review snapshots

Rich copying and pasting a complete new review pill between BB chat drafts SHALL transfer an independent editable snapshot of its entire review context at copy time.

#### Scenario: Paste across chats

- **WHEN** a reviewer copies a pill in one chat and pastes it in another
- **THEN** the destination contains a new pill with the full quote, any supplied comment, original relative path, source range, section if present and any recorded current location or outdated warning
- **AND** later editing, deleting or submitting either entry leaves the other intact, including after draft restoration

#### Scenario: Paste repeatedly

- **WHEN** a reviewer pastes the same rich selection twice into a draft containing other content
- **THEN** each pasted occurrence is independently editable and can reach the agent separately even with an identical label
- **AND** surrounding pasted text and unrelated draft content follow normal BB paste behavior

#### Scenario: Keep foreign context separate

- **WHEN** a destination has the same relative path and matching text in another thread or workspace
- **THEN** the copied context is inspectable as a snapshot without claiming a verified local match
- **AND** pasting or editing it grants no file access and creates no local highlights, session membership or touches

#### Scenario: Paste plain text or invalid data

- **WHEN** only the visible label is pasted as plain text or the copied metadata is incomplete or invalid
- **THEN** the label alone cannot recover feedback and no valid review, lookup or source association is fabricated
- **AND** a recognized failed review import reports the failure without corrupting the draft
