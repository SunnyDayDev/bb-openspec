# Proposal

## Why

Reviewers who follow a file link in chat or select a file in BB have to find the same document again in the OpenSpec catalog to annotate it. Opening the document directly in the side panel would keep the review in the current thread.

## What Changes

- Offer OpenSpec for `spec.md`, `proposal.md`, `design.md` and `tasks.md` when BB selects the plugin for a live file preview.
- Show the existing reader for canonical specifications, active change deltas and active change artifacts in the thread's verified primary workspace. Keep one review tab per document across file opens, catalog actions and internal links.
- Leave unrelated names, archived changes, nested projects and files outside the workspace to BB. Respect explicit opener choices. Preserve targeted line navigation.
- Keep editing, diff and historical views, discovery rules and Current session membership rules unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `document-viewer` gains a side-panel entry point with source checks, tab reuse and safe fallback.

## Impact

The BB app registration, document navigation and workspace verification adapters need changes. The existing catalog classifier and read-only viewer supply document rules and review behavior. No new package, preference write or data migration is planned.

BB matches filenames globally before extensions. For example, an unrelated `docs/tasks.md` may reach BB's built-in preview instead of a third-party Markdown opener. Document this limitation and the per-name choice under Settings → Files → File openers.
