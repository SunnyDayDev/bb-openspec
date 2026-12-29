# Proposal

## Why

Reviewers currently have to read a serialized object in BB to verify what they are about to send. Technical offsets obscure the location, passage and feedback.

## What Changes

- Present each new review as a compact, labeled line beside the native book marker. Keep all agent-facing context visible and distinguish outdated and relocated passages.
- Preserve exact selections, independent edits and deletion, and support pending reviews made by earlier versions.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `review-annotations` gains a readable, reversible draft format and compatibility guarantees.

## Impact

Changes the composer adapter, marker validation, English resources, tests and documentation. No new dependencies, retrieval, network access, storage, document writes or changes to BB submission.
