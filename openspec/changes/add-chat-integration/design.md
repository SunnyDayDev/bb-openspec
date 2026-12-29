# Design

## Context

The viewer already owns local annotations and a verified document snapshot. SDK 0.6.343 resolves a provider item with only its ID. Neither a UUID nor a signed ID establishes the destination of a copied mention.

## Goals / Non-Goals

Preserve local preparation without a matching composer. Keep confirmed chat entries self-contained across restoration and retries. Avoid any independent collection of private records or hidden context lookup.

## Decisions

- Use a native pill with a registered monochrome book icon and short label. Search is empty. The resolver validates marker syntax and only returns a constant explanation. No ID authorizes a read. Put the complete handoff in visible one-line JSON with escaped user strings, including source coordinates. Keep grouping and mapping metadata in the marker. BB owns draft persistence.
- Only recognize well-formed entries for the verified document scope. Treat them as untrusted display data. Recheck a fresh document read, visible component lifetime, composer key, thread and environment before appending. Use end insertion without block trimming. Apply viewer edits via synchronous replacement of an unchanged entry with UTF-16 range adjustment.
- After insertion use the verified session mutation path with an explicit review action. It shares the existing touched set and replay and detach semantics. A failed save cannot roll back a draft the user may already be editing.

## Risks / Trade-offs

- Inline data takes space and a pill alone can be removed separately. Explain whole-line removal before insertion and provide one-step deletion in the viewer. Track compact destination-bound resolution separately.
- Concurrent document changes after verification remain possible. Keep revision metadata and suppress obsolete highlights. Relocation and submission lifecycle are separate work.
- BB draft and message limits apply. No KV payload size limit or independent cleanup job.

## Migration Plan

Existing local notes remain local. Older plugin versions lack the marker provider. Remove markers before rollback to retain visible text.
