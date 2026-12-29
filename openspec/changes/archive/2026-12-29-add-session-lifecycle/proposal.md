# Proposal

## Why

Reviewers need Current session to follow surviving work as files move or disappear. They also need a way to dismiss all attachments without disturbing a draft or changing project files.

## What Changes

- Reconcile members and exact touches against complete inventories, following verified moves and excluding copies.
- Clear the current session from its panel and protect detach and clear decisions across replay.
- Retire saved sessions when BB deletes a thread. Preserve them on archive.
- Exclude document edits, draft manipulation, Git inference and changes to agent attribution sources.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `spec-catalog` gains session reconciliation, clearing and retirement.

## Impact

Host metadata, catalog refresh, session storage and tracking, panel controls and behavioral tests. No new dependencies.
