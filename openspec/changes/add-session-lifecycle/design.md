# Design

## Context

The catalog merges host patches into complete snapshots. Membership stores relative keys and touched paths. Tracking serializes changes by thread and remembers a bounded set of completion identities. Activation can skip the catalog for an empty root.

## Goals / Non-Goals

Keep reconciliation independent of BB. Use verified host metadata without sending filesystem identities to the app. Preserve same-path editor saves. Do not follow moves across workspaces or derive identity from file contents.

## Decisions

- Serialize catalog reconciliation with membership writes and recheck the resolved scope. Skip incomplete results. A confirmed empty probe can also prune attachments. Use the existing catalog cache so a patch never stands for the entire workspace.
- Keep opaque file and change directory identities from host metadata, including device, inode and creation time where reliable. Follow a unique match within the same category, rejecting ambiguous links. Matching text, dates or names alone cannot prove a move. Keep exact paths for ordinary replacements.
- Add a strict pathless clear operation in the existing mutation flow. Drain pending edits first and retain completion digests beyond the recent window so old identities cannot return as fresh edits. Avoid storing event payloads.
- Group KV session keys by opaque thread prefix for deletion even after restart. Drain queued work before removal. Archiving only stops tracking. Keep navigation storage independent.

## Risks / Trade-offs

- Partial scans and uncertain identity → keep saved state on incomplete evidence, and require manual attachment for unverified moves. Separate snapshots may miss intermediate filesystem changes.
- Storage failure or capacity → fail safely and allow retry. Keep replay data private and remove it with the thread. Cleanup must never block BB deletion.
- Scope races → revalidate around reads and order local writes by thread. Host and KV operations cannot share a transaction.

## Migration Plan

Read the previous scope-only record on first verified access, migrate it to the thread prefix and learn identities from verified paths. Older builds cannot read the new records. Unvisited legacy keys cannot be attributed from their digest alone.
