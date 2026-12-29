# Proposal

## Why

When a reviewer leaves during watcher startup, a late native subscription can survive cancellation. A signal received before workspace confirmation can also interrupt a read.

## What Changes

- Release cancelled registrations even if the native subscription arrives later.
- Accept refresh hints only from successful registrations confirmed for the current workspace.
- Check existing discovery, viewer, recovery and privacy behavior with deterministic regressions.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `openspec-activation` — clarify the lifetime and verification of native monitoring across startup, failure and cancellation.

## Impact

Host and server monitoring, tests and documentation. No new dependencies, storage, commands, UI, submission behavior or workspace writes.
