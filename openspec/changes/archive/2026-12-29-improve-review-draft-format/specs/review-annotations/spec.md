## ADDED Requirements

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
