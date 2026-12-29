# Design

## Context

Membership already groups documents and projects them onto the verified inventory. The server currently keeps a process-local map. BB exposes debounced thread event notifications and paged history. Completed rows identify the thread but carry no historical environment or root.

## Goals / Non-Goals

Preserve manual control, avoid guessing authorship and keep content out of storage. Leave settings, cleanup and rename reconciliation to separate changes.

## Decisions

- Start a checkpoint at the latest completed item for a qualifying thread workspace. Use thread event notifications for live updates and session reads for catch-up. Read only completed items in ascending pages with an exclusive cursor, bounded by the observed head. Drop continuity on process start, changed scope or rewritten history. A fork starts at its own head. Backfilling earlier rows could misattribute inherited work.
- Accept successful file changes only. Convert paths using the verified host root, classify before targeted host discovery and intersect with verified files. Recheck scope before committing. A Git diff or filesystem notification cannot prove authorship.
- Serialize event processing and manual mutations by thread. Consume pending edits before detach. Persist a validated membership snapshot in plugin KV under a separate opaque workspace key. Advance the running checkpoint only after successful mutation. On history failure isolate the gap from manual operations. Reopening after restart restores saved decisions and starts a fresh checkpoint.
- Keep the session query and reuse existing safe error and retry paths. Add a localized coverage notice to Current session.

## Risks / Trade-offs

- Shell edits, unsupported providers and gaps before a verified checkpoint may be missed. Offer manual attachment. Revalidate on subsequent reads within continuous tracking.
- Very large sessions may exceed BB's KV row limit. Report failure and never acknowledge an unsaved mutation.
- Host checks and storage cannot form one transaction. Reject stale in-flight work and isolate every write by resolved scope. No event payload, diff or absolute root belongs in stored membership.

## Migration Plan

There is no durable membership to migrate. Earlier versions ignore the new keys on rollback.
