# Proposal

## Why

Reviewers can lose sight of pending feedback when a document changes or BB starts sending a draft. They need trustworthy locations and a way to share the original quote even after deletion.

## What Changes

- Reconcile local and draft feedback on verified document reads, including proven moves.
- Expose changed, missing and ambiguous context as outdated with the original location.
- Keep pending work through submission, cancellation and failure until BB accepts it or the reviewer removes it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `review-annotations` gains relocation, outdated handoff and submission recovery.

## Impact

Affects the viewer, scoped read metadata and native composer adapter. Excludes automatic submission, editing workspace files, independent review history and edits to queued or sent messages.
