# Proposal

## Why

Reviewers need to see which examples belong to a requirement and distinguish changes and obligations while reading long OpenSpec documents in BB.

## What Changes

- Group named requirements and their scenarios without changing the order, copyable text or source coordinates.
- Distinguish the four delta headings with BB theme colors and their original labels.
- Emphasize normative and scenario keywords outside code.
- Exclude validation, editing, navigation, task progress and review actions.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `document-viewer` gains semantic presentation of OpenSpec Markdown.

## Impact

Only the app's read-only Markdown view and its tests change behavior. No new dependency, host API, storage or workspace access is needed.
