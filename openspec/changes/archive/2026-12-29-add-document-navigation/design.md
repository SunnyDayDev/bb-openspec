# Design

## Context

The reader unmounts while hidden and replaces its selectable article on a new revision. BB deduplicates action tabs by key and persists parameters. The existing renderer knows source offsets and groups only requirements and scenarios.

## Goals / Non-Goals

Preserve the source map, visibility checks and stable catalog identity. Avoid global shortcuts, browser URL handling, persisted search text and additional workspace access.

## Decisions

- Build the outline and search index from rendered text runs during the existing Markdown traversal. Keep folds in the viewer and hidden passages searchable. Searching raw Markdown would expose syntax and miss formatted phrases.
- Use native controls, a focused key handler and a bounded scroll area. Split highlighted runs with their own offsets to keep selections accurate. Reveal ancestors before scrolling.
- Resolve relative segments against the current path, reject escapes and encoded separators and classify the result. Leave final authorization to the existing document RPC. Share the catalog tab key. Carry pending anchor requests in memory so BB cannot replay them from persisted parameters.
- Use scoped in-memory reading state and the action tab close callback. Record nearby rendered content and pixel distance for changed revisions. Persistent history would outlive the tab.

## Risks / Trade-offs

- Large documents increase search and rendering cost. Reuse parsing and index results across navigation steps.
- Repeated or removed text can make recovery ambiguous. Prefer nearby matches and clamp the fallback.
- Missing anchors and panel failures need local resource messages. Unreadable targets keep the verified tab's unavailable state.
- BB can drop tabs without close callbacks. Keep state ephemeral and avoid retaining full snapshots.

## Migration Plan

Keep the existing tab parameters and RPC contract. No migration or stored records are required. Reverting the app changes restores the previous viewer.
