# Proposal

## Why

BB reviewers need a focused list for one thread without losing the context of a change or modifying project documents. Today the panel always shows the full inventory.

## What Changes

- Default to Current session and switch to All specs in the same catalog.
- Attach or detach a canonical specification or a whole active change in All specs.
- Keep exact touched paths separate from group membership and use the latest inventory for siblings.
- Exclude automatic event collection, persistence across plugin restarts, rename tracking and annotation actions.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `spec-catalog` gains session membership, attachment controls and a shared tree for both views.
- `openspec-activation` opens the selected catalog view.

## Impact

The BB server keeps session metadata in memory. The app uses scoped RPCs and the existing catalog, navigation and viewer. No new dependencies or workspace writes.
