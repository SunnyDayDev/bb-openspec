# Proposal

## Why

OpenSpec reviewers can locate a passage but lose its context when they move focus to write feedback. They need a way to prepare a quote or comment while keeping the file read-only.

## What Changes

- Bind independent review annotations to verified document selections.
- Offer Copy and Add to Chat preparation from the selection with keyboard access.
- Show unsent fragments in context and allow local edits, cancellation and deletion.
- Exclude composer integration, submission, persistence, batch queues and relocation after edits. Indicate when chat insertion is unavailable.

## Capabilities

### New Capabilities

- `review-annotations` covers preparing and managing source-bound feedback.

### Modified Capabilities

None. The document viewer supplies its existing selection and access guarantees.

## Impact

Extend the document tab, Markdown highlighting and English UI resources. Use the existing BB clipboard API. No new dependencies, workspace writes or server endpoints.
