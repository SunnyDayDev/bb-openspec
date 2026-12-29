# Spec Delta

## ADDED Requirements

### Requirement: Summarize read-only Tasks

The viewer SHALL show completed and total counts and the nearest whole percentage for an active Tasks document and each nonempty group under a document-level second-level heading. A first- or second-level heading ends the previous group.

#### Scenario: Review task groups

- **WHEN** a Tasks snapshot contains checked and unchecked Markdown list items, including nested items, repeated labels and tasks outside groups
- **THEN** each item counts once overall and once in its enclosing group if present, with both lowercase and uppercase checks counted as done
- **AND** checkboxes remain disabled and selections across groups keep their source text and coordinates without progress labels

#### Scenario: Continue a list item

- **WHEN** a later paragraph within a list item starts with a checkbox marker
- **THEN** the marker stays selectable text and only a marker at the start of the item creates a checkbox and contributes to progress

#### Scenario: Exclude examples and empty groups

- **WHEN** a group or document contains only prose, quoted examples, code or invalid markers
- **THEN** it contributes no tasks and has no progress label, while a real list with only unchecked tasks shows zero percent

#### Scenario: Limit progress to the current checklist

- **WHEN** the reviewer opens another kind of document containing checkboxes or a saved Tasks snapshot replaces the previous one
- **THEN** other document kinds show no progress and Tasks shows only the latest verified counts, dropping them if no items remain
