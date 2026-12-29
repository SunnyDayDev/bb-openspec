## ADDED Requirements

### Requirement: Separate review actions from the passage

The viewer SHALL group themed review actions with visible keyboard focus, text status and the checked book on chat preparation and confirmation.

#### Scenario: Prepare a review by keyboard

- **WHEN** a reviewer prepares selected text and enters a Unicode comment
- **THEN** the editor receives focus and retains the quote and exact comment while confirmation and cancellation remain reachable at narrow widths

#### Scenario: Leave host shortcuts alone

- **WHEN** a modified Escape or an input composition occurs in the editor
- **THEN** it does not cancel editing or discard content, while plain Escape still cancels and focuses the article
