# Proposal

## Why

BB reviewers need prompt feedback after saves without repeated scans, checklist parsing or full document reads while idle.

## What Changes

- Follow root initialization and removal and invalidate affected views on coalesced native events.
- Refresh changed catalog branches and progress, recovering from lost events.
- Distinguish deletion from temporary failures, keep reading position and offer manual refresh.
- Exclude session membership, edit attribution, annotations and document writes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `openspec-activation` follows marker and subscription lifecycles without polling.
- `spec-catalog` reconciles targeted filesystem updates.
- `document-viewer` refreshes verified snapshots with explicit recovery states.

## Impact

Changes the host entry, server subscriptions, RPC contracts and native tab components using the pinned SDK. No persistent data migration.
