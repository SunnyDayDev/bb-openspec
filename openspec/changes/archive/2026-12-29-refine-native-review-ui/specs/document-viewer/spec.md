## ADDED Requirements

### Requirement: Navigate with compact controls

The viewer SHALL group outline, folding, find and refresh controls in a wrapping, theme-aware area with visible keyboard focus and names and tooltips for icon actions.

#### Scenario: Review headings

- **WHEN** a reviewer opens a structured document
- **THEN** the outline shares the available width with compact folding and search actions and keyboard focus is visible on the article, disclosures and links

#### Scenario: Find without headings

- **WHEN** a narrow viewer has no outline and a search has no results
- **THEN** find remains available, match navigation is disabled, the miss is announced and closing find returns focus to the article
