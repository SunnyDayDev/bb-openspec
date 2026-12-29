# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
