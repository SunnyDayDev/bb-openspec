# Proposal

## Why

Reviewers currently count disabled checkboxes by hand and must open each change to see how much remains.

## What Changes

- Summarize the whole Tasks document and each nonempty task group while preserving text selection.
- Show a percentage on each change and counts beside Tasks in any catalog view. Refresh after saves.
- Keep editing, session membership and workspace monitoring infrastructure out of scope.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `document-viewer` reports progress in active Tasks documents.
- `spec-catalog` permits scoped Tasks reads for progress after metadata discovery.

## Impact

Share GFM task recognition between the host and the reader. Extend catalog metadata with optional counts and update the native tab UI. No new dependencies or stored state.
