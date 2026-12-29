# Spec Delta

## ADDED Requirements

### Requirement: Group requirements and scenarios

The viewer SHALL visually group each document-level `### Requirement: <name>` and nest its `#### Scenario: <name>` groups, using the original headings as accessible names. Each group ends at the next document heading of equal or higher rank or at the end of the document.

#### Scenario: Read and select across nested scenarios

- **WHEN** a reviewer reads a requirement with multiple scenarios and selects across them
- **THEN** the groups keep headings and bodies in source order with no extra copyable labels
- **AND** the quote, starting section and original source coordinates still identify the selected passage

#### Scenario: Preserve ordinary sections

- **WHEN** a heading is unnamed, unfamiliar, quoted, inside an example or a scenario outside a requirement
- **THEN** it remains readable Markdown without starting a requirement or scenario group
- **AND** an ordinary peer heading ends the preceding group

### Requirement: Distinguish OpenSpec delta headings

The viewer SHALL accent document-level second-level headings for ADDED Requirements in green, MODIFIED Requirements in amber, REMOVED Requirements in red and RENAMED Requirements in blue using the BB theme.

#### Scenario: Read changes without relying on color

- **WHEN** a reviewer scans the four delta headings
- **THEN** each carries its corresponding accent and keeps its selectable, accessible operation label

#### Scenario: Avoid false delta labels

- **WHEN** the same words appear in prose, a different heading level, a quoted example or a longer heading
- **THEN** they receive no delta accent

### Requirement: Emphasize OpenSpec keywords

The viewer SHALL use BB theme styling to highlight standalone uppercase SHALL, MUST, GIVEN, WHEN, THEN and AND in Markdown prose, including formatted text.

#### Scenario: Select highlighted text

- **WHEN** a reviewer selects through keywords in prose and formatted steps
- **THEN** the highlighted words retain their spelling, surrounding whitespace and original source mapping

#### Scenario: Keep code and unrelated words unchanged

- **WHEN** keywords occur in inline, indented or fenced code, within larger words or identifiers, or in a different case
- **THEN** they remain readable without keyword highlighting
