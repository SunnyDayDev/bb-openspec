# Design

## Context

See [the proposal](proposal.md) and [viewer scenarios](specs/document-viewer/spec.md). The app currently registers a fixed catalog and an action tab. In `src/document-tab.ts`, `openDocument` keys that tab by opaque scope and exact path. Its close handler releases local review memory and reading position. The catalog and internal links already use it. A BB file opener renders inside a separate file tab.

## Goals / Non-Goals

Keep one owner for document reads, live updates, bookmarks and reviews. Identify the requesting workspace without depending on catalog visibility, session membership or a full scan. Keep the existing tab key and stored parameters stable. Exclude general Markdown rendering, editor replacement outside live previews and changes to tracking or storage.

## Decisions

### Select exact names, then classify the path

Register one `app.slots.fileOpener` with `extensions: []` and `experimental_filenames` listing the four names in the proposal. A Markdown extension registration would compete for every Markdown file. SDK 0.6.343 matches names case-insensitively and forbids path separators in these patterns. Leave selection to BB, including Open with and user overrides.

Handle only workspace sources with thread and environment IDs. Render the supplied `Original` directly for other sources and unrelated paths. Reject malformed workspace paths such as traversal before delegation. Reuse `classify` from `src/catalog.ts` on the exact relative path, without prefix stripping, case folding or decoding. A name match alone never authorizes a read.

### Resolve a single candidate on the server

Add a typed, cancellable query alongside `queries.document`. Validate IDs and path again, compare any supplied project and host IDs against the resolved workspace and use the existing before/after checks in `src/server.ts`. Extend the scoped callback to expose the verified project ID internally if needed. Derive the root and host from BB. Never accept a client root.

Use targeted host discovery for the one classified path and require a positive exact regular-file match under the primary root. Return only the opaque scope ID or an unavailable outcome. The full catalog query also reconciles membership and would make opening dependent on unrelated work. Keep the independent access and revision checks in the document reader. If verification fails, withhold content and use the existing generic unavailable state. Once open, normal missing-file and retry behavior applies.

### Hand off to the existing action tab

Rendering a second reader in the file tab would split tab identity and make local note cleanup ambiguous. Instead, capture the initiating selected file tab's ephemeral key while it is visible. Check the panel, source, path and current request again after verification. Require an unambiguous matching selected file tab and a closable key. Never infer ownership from a title or a path search alone. Cancel obsolete requests on selection changes, unmount or context changes.

Call `openDocument` once for the verified scope and path. Only after acceptance, close the captured preview key if it still identifies the same file tab. Never close the newly selected tab by default. Keep BB's bound preview on decline or ambiguous identity. Guard against re-entry for a leftover preview until its key leaves the panel, including across remounts. Discard keys on removal and never persist them. Test this handoff in BB because panel mocks cannot establish how the shell exposes file-opener tabs.

### Preserve source line requests

Extend the existing one-shot fragment handling with a mutually exclusive line target keyed by the same document identity. Treat each fresh `experimental_lineRange` object as a request even for identical numbers. The latest request wins. Clear pending targets on decline, supersession or close. Keep targets out of tab keys and saved parameters.

After a verified render, map one-based inclusive lines through the viewer's source map and rendered runs. Reveal the range using the existing fold-aware navigation, after bookmark restoration. Give safe feedback for an unmappable target. Matching by quote text would misdirect repeated passages.

## Risks / Trade-offs

- Global filename precedence → `Original` is BB's built-in preview. It cannot replay another plugin's extension choice. Explain this in the user guide and verify per-name overrides.
- Experimental SDK behavior → check filename-only selection, panel keys, visibility and close refusal on BB 0.52.1 before enabling the handoff. If ownership is uncertain, preserve the preview. Require a successful normal handoff in the live check.
- File replacement or workspace change during navigation → discard obsolete results, recheck scope on entry and keep paths and diagnostics out of errors.

## Migration Plan

Ship the registration with its matching query and viewer changes. Existing catalog tabs retain their keys. Rolling back removes the registration and restores BB's opener selection without a storage migration.
