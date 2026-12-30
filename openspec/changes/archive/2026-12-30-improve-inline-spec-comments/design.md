# Design

## Context

The [proposal](proposal.md) changes the unit of review in the draft. Today `review.ts` renders controls after the article. `draft-review.ts` pairs a marker with a visible body. The body supplies agent context even when a v1–v3 marker resolves to a generic explanation. BB SDK 0.6.343 passes only the item ID to the mention resolver and resolves a repeated item once per message.

Inline Comments v0.1.4 registers a file opener around BB's Markdown preview. OpenSpec renders its own document tabs. Inline Comments also resolves a mutable record by ID, so editing or deleting that record affects every reference. That conflicts with independent copies.

## Goals / Non-Goals

Keep source mapping and reconciliation in the existing domain model. Separate a portable statement supplied by a user from a verified location in an open document. Use BB for draft persistence, dictation and submission. Avoid a second comment store, global changes to BB selection menus and dependencies on another plugin's private state.

## Decisions

### Anchor one editor to the interaction

Keep the verified passage and editor input in review state. Capture the selection's visible client rectangles before focus moves. Render actions outside selectable content, above the selection where space permits. Anchor creation below its last visible line and editing at the invoked fragment or pill. Flip and clamp to the available viewport, recomputing on scroll, resize and layout changes. Resolve replacement spans by source offsets after rerender. A stale DOM range cannot select a new passage.

Use a compact accessible panel within reach if the anchor disappears or the keyboard leaves too little room. Keep unsaved input, cancellation, local navigation, outdated confirmation and recovery available. Restore focus to the invoker or the article on cancellation. Use BB's voice textarea when available, with plain input as fallback. Enable Add as soon as the editor opens for a valid selection and eligible draft. Keep the existing scope, freshness and submission checks. Distinguish desktop Enter from Shift+Enter, composition, touch input and host shortcuts.

### Keep the quote when the comment changes

Reviewers can collect several passages for one question in chat. Keep the existing optional comment semantics for Add, Keep locally and Save. Treat empty or whitespace-only input as an absent comment and preserve nonblank input exactly. Omit absent comments from the snapshot, preview and agent context. Use the quote to identify these entries in an overlap chooser. Opening a quote from the passage or its pill allows adding text later. Clearing the field and saving retains the review ID, source evidence, pill and any valid highlight. Delete removes the review. Plain Copy still copies only the rendered quote.

### Identify comments at a point

Extend the existing sweep over rendered spans to retain the set of covering annotation IDs per segment. Deduplicate IDs across formatting and find fragments. Use stable document order, then existing review order for ties. Never infer identity from the displayed snippet. This handles repeated quotes and folded gaps without rescanning all rendered text on each pointer move.

Share a preview and editor between local notes, projected draft entries and draft pills. Hover or focus previews are read-only and yield to active editing. A click after dragging a selection must not open an editor. Preserve link and disclosure activation, and offer keyboard access through review navigation. Only a verified matching document can emphasize the source.

### Put the snapshot in the new mention

Use a versioned v4 item ID carrying a fresh review UUID and a lossless, URL-safe encoding of a strictly validated snapshot. Include the relative path, original range and section, quote, optional comment, current or outdated state, revision, opaque origin scope, optional file identity and mapping evidence needed by `reconcile.ts`. Omit absolute roots, credentials, raw workspace keys and unrelated document content. Keep the native book icon and a short quote label. Derive the preview and agent text from the same decoded fields. Show the quote and any supplied comment. Keep all source details inspectable, including long content.

Treat the entire pill, including its identifier and rich clipboard representation, as sensitive user content. Explain this before Add. Encoding offers no confidentiality. Avoid logging it. Validate version, lengths, shape, paths, coordinates, folded spans and state consistency before use. Render as inert text and clearly delimit quoted data in agent context. A valid snapshot conveys its own data only. It cannot authorize a lookup, tool, workspace read or claim of current file validity. Keep search empty. Reject malformed or unsupported context safely without echoing input.

A private server lookup would turn a copied identifier into authority to read a record without knowing the destination. Hiding an adjacent draft line visually would still leave two independently removable parts. A self-contained snapshot avoids both problems and survives queueing without record expiry.

### Separate draft ownership from source verification

Use a small app-level BB adapter for the matching composer, including when its document tab is closed. Route only OpenSpec review mentions. Use BB's composer snapshots, mention clipboard helpers and an overlay. Isolate DOM handling for pill hit testing in the adapter, verify the plugin, provider, live composer and exact mention occurrence, and dispose listeners on unmount. Keep a keyboard-accessible route to draft actions if host markup changes. Other plugins and sent or queued content stay untouched.

For a new review, preserve the current fresh document check and post-insert attachment logic in `chat.ts`. For an existing draft pill, compare its captured content and identity against the latest draft inside a synchronous replacement. Preserve surrounding whitespace, attachments, unrelated mentions and their UTF-16 ranges. Recheck composer lifetime, submission state and scope. On a conflict, keep the editor input and leave the draft alone.

Rich paste imports a value. Give each pasted occurrence a fresh UUID while retaining immutable source evidence. Use the BB rich clipboard representation to recognize an explicit paste, rewriting only the imported mentions and preserving mixed content and insertion position. Never infer a paste from a duplicate ID in a restored draft. Treat unexplained duplicates as conflicts. A plain text paste cannot reconstruct hidden fields.

A destination composer owns its copy. A different origin scope is shown as copied context with its recorded location, never as a verified local match. Even an identical path and quote cannot trigger highlighting, automatic attachment, a source read or reconciliation there. Editing the comment replaces only this draft snapshot. Within the original scope, normal verified relocation updates each eligible pending entry independently. Keep local-only notes in tab memory until explicitly added.

### Preserve earlier drafts

Continue reading complete v1–v3 entries and resolving their marker IDs generically. Keep their visible bodies through restoration, automatic location updates and ordinary submission. Only an explicit save upgrades the targeted legacy pair to one v4 pill. Preserve legacy quote-only entries until edited or deleted. A damaged pair remains ordinary text where applicable. Explain legacy marker-only deletion separately from atomic removal of new pills.

## Risks / Trade-offs

- **Payload size and exposure.** Encoded identifiers expand with long quotes and can be copied outside BB. Measure the supported round trip through BB Desktop/Web, clipboard, persistence, queue and resolver using synthetic data. Bound decoding and preflight insertion against verified limits. Reject overflow without truncation or partial edits. Check host diagnostics for accidental content exposure before release.
- **Host behavior.** SDK declarations and simulated DOM checks cannot prove pill placement, paste timing or native undo behavior. Verify mixed and repeated paste in an isolated BB instance early. If the host cannot preserve independent snapshots, revisit the adapter before shipping. Never silently substitute shared mutable references.
- **Stale callbacks and missing adapters.** Dismiss stale previews and cancel pending placement work. Keep recoverable input on failed insertion or replacement, and retain BB's existing submission recovery. A failed session attachment remains separately retryable.
- **Original context can age.** Offscreen and foreign snapshots describe the last captured state. Only verified viewer reconciliation can claim a new location. Warn visibly on an outdated snapshot, including in its compact representation.

## Migration Plan

Ship the compatible reader and resolver with the new writer. Exercise mixed drafts, reload, queue return and edits before enabling new writes. No bulk rewrite or database migration is needed. For rollback, disable new writes while retaining v4 reading and resolution until pending entries are cleared or converted with user consent. Older builds cannot resolve v4 pills.
