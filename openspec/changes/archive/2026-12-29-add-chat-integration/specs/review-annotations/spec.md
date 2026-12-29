## ADDED Requirements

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
