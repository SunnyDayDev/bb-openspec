# Proposal

## Why

OpenSpec reviewers currently move from a passage to controls below the document, then manage a marker and a long line of context in the BB draft. Keeping the discussion next to the passage and making each review one inspectable item will help reviewers handle several comments without losing their place.

## What Changes

- Place Copy and Add to chat beside a selection. Open a focused editor there with optional BB dictation, cancellation and keyboard controls.
- Allow reviewers to collect several quotes for one question in chat. Each quote keeps its source context whether the reviewer adds a comment immediately, writes one later or clears it. Delete removes the entire review.
- **BREAKING** Replace new review lines with a single book pill showing a short quote. Let the reviewer inspect everything the agent will receive and edit pending comments next to either the pill or the marked text.
- Preview all comments at a shared passage and offer a choice when they overlap. A pill always targets one comment.
- **BREAKING** Make a complete new pill portable across BB chats. Pasting transfers an independent snapshot including source context. It grants no access to the source workspace. Earlier marker IDs retain their existing behavior.
- Preserve exact source mapping, local notes, relocation, outdated warnings, submission recovery and existing draft compatibility.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `review-annotations` covers selection actions, optional comments, previews, editing, portable draft entries and agent handoff.

## Impact

The viewer, selection and highlight rendering, BB composer and mention adapters, review messages and tests change together. The existing document mapping and session attachment rules still apply. The plan includes compatibility checks for BB clipboard data, draft restoration and earlier markers.

The change applies to OpenSpec tabs only. It adds no Inline Comments dependency, replacement for BB's file preview, side chat action, workspace writes, automatic sending or edits to previously submitted messages.
