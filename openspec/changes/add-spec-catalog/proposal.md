# Proposal

## Why

BB reviewers can detect an OpenSpec workspace but cannot see what it contains. They need a reliable inventory even when a change is unfinished or one directory cannot be inspected.

## What Changes

- Show All specs in the existing tab with collapsible groups for active changes and canonical specifications.
- Discover only supported document metadata in the current worktree. Preserve verified siblings and report incomplete results.
- Keep rows informational. Exclude opening, search, sort controls, persistence, progress, watching and document edits.

## Capabilities

### New Capabilities

- `spec-catalog` covers discovery, grouping and the read-only hierarchy.

### Modified Capabilities

- `openspec-activation` replaces the panel's detection message with the catalog for eligible workspaces.

## Impact

Extend the host entry, scoped server RPC, app, English resources, tests and documentation. No new dependencies or installation steps.
