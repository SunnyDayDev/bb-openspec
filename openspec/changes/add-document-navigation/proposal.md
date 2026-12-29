# Proposal

## Why

Reviewers lose their place in long OpenSpec documents when switching tabs or following references. They need keyboard access to sections, matching text and related documents inside the viewer.

## What Changes

- Add a collapsible section outline and jumps that reveal hidden destinations.
- Find rendered passages with focused shortcuts, highlighting and previous/next controls.
- Allow explicit navigation through local Markdown links to supported files and headings. Explain unavailable destinations.
- Remember each open tab's place through switches and edits.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `document-viewer` permits confined link actions and adds section navigation, local find and reading position recovery.

## Impact

Changes the app viewer, native tab integration, resources and behavioral checks. Reuse scoped document reads. Exclude external navigation, workspace writes, annotation actions, session tracking and permanent reading history.
