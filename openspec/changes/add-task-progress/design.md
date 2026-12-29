# Design

## Context

Discovery walks metadata. The host already has a confined UTF-8 reader and the server rechecks the thread workspace around catalog calls. The GFM renderer exposes disabled task markers and maps selections to normalized input. All specs is currently the fallback for Current session.

## Goals / Non-Goals

Keep one counting rule, preserve source offsets and keep checklist contents on the host for catalog requests. Session membership and a new watcher belong to separate changes.

## Decisions

- Traverse the existing GFM syntax tree. A line pattern could count fenced examples. Skip block quotes and key groups by heading position so duplicate titles remain distinct. Use the OpenSpec second-level group convention and include deeper subsections until the next peer or higher heading.
- Render progress beside the source blocks with localized, nonselectable labels excluded from selection mapping. Keep headings and checkbox text intact.
- Enrich discovered Tasks metadata on the host with optional integer counts using the same verified reader. Avoid an app request for every document. Group before search so a matching sibling retains its change percentage. Both views consume the same tree with their own documents.
- Refresh the visible catalog on the reader's five-second cadence until native monitoring is available. Reuse scoped queries, suppress overlapping refreshes and release timers on exit.

## Risks / Trade-offs

- Large workspaces require extra parsing. Read checklists sequentially and only during catalog requests, with no persistent content cache. A concurrent save may need another refresh.
- Read or parse failures omit individual counts. Existing catalog and viewer failures retain their generic messages. Optional counts keep old metadata valid. No data migration is needed.
