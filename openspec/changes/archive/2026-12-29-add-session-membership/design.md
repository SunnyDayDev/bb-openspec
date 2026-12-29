# Design

## Context

The fixed BB tab already resolves the thread workspace, returns an opaque scope ID and restores both view values. Its heading and tree currently assume All specs. See proposal.md for scope.

## Goals / Non-Goals

Keep one native panel and one grouping, search and progress pipeline. The membership model accepts a confirmed touch as a domain event. Attribution, durable checkpoints and identity reconciliation belong to separate changes.

## Decisions

- Index a canonical member by exact path and a change by its own directory. Keep touched paths per member. Intersect these identities with the latest grouped inventory before search. Copying siblings at attachment time would miss newly discovered documents.
- Keep a server map per plugin instance keyed by the verified opaque scope. A separate tagged membership read allows refresh without rescanning the entire catalog. Component state alone would lose attachments on unmount.
- Accept only explicit attach or detach operations on a supported document. Use one visible representative of a change, verify attachment against targeted host discovery and recheck the scope before applying. Keep touches out of the manual RPC.
- Use native buttons with pressed states and BB icons. Keep actions separate from disclosure and viewer controls. Use the existing navigation writer for view selection.

## Risks / Trade-offs

- Session metadata remains in memory until detach or plugin restart. A reused path may regain membership until lifecycle reconciliation is available.
- Requests may fail or race with context changes. Key reads by scope, reject stale writes and offer safe feedback and retry. A disappearing representative may require refreshing the inventory.
- Persistent navigation is compatible with earlier builds. Rolling back restores their All specs fallback and discards volatile membership.
