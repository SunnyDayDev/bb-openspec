# Design

## Context

The stable SDK exposes watched RPC reads, tagged invalidation, native directory watches and ephemeral host signals. Existing panel queries and the imperative reader use five-second timers.

## Goals / Non-Goals

Keep observers, in-flight work and metadata bounded by active contexts. No background indexing, persistence of snapshots, workspace writes or new dependencies.

## Decisions

- Watch the verified workspace parent with native exclusions for unrelated entries and archive. Watching only an existing openspec directory would miss initialization and root replacement. Filter normalized events again before emitting bounded relative hints. Use native debounce and maximum wait.
- Tie native leases to watched RPC reads. Route by authenticated host and unique subscription, invalidate only relevant tags and release on cancellation and teardown. Recheck the thread around reads. Use the SDK query cache for visible documents so invalidations during a read request another revision.
- Keep catalog metadata in memory only for monitored reads. Replace affected path subtrees using the confined discovery and Tasks reader. Trust current metadata over event order. Use full discovery for entry, manual recovery, uncertain batches and missing history.
- Keep stale contents only for transient file errors in a verified viewer. A missing file, unsafe path or changed workspace clears content. Reuse bookmarks and English resources.

## Risks / Trade-offs

- Ephemeral notifications or unavailable hosts → refresh on entry, invalidate on worker loss, offer manual refresh. No timer fallback.
- Race during setup or shutdown → recheck after subscribing, ignore obsolete generations and release late subscriptions.
- Broad directory operations → allow bounded subtree scans or full reconciliation if precision is lost. Reuse existing partial-result warnings.

## Migration Plan

Deploy app, server and host together. Roll back together without changing stored navigation.
