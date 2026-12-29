# Proposal

## Why

Reviewers lose their place in long catalogs when switching tabs. Finding recent work or a particular capability requires scanning the whole tree.

## What Changes

- Sort changes and specifications by modification time or name in either direction.
- Search names across scripts, temporarily expanding matching branches.
- Restore view preference, ordering and disclosure state per thread and worktree without saving search text.
- Keep All specs as the only available view here. Session membership, the session screen, global settings UI and document actions are separate work.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `spec-catalog` gains ordered, searchable and remembered navigation.

## Impact

The catalog model, BB panel, plugin storage and server RPC change together. Discovery remains read-only. No new dependencies or project configuration are required.
