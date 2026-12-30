# Architecture

## Product boundary

OpenSpec adds a catalog and read-only document tabs to qualifying BB threads. The [app](../src/app.ts) requests data by thread and environment through [validated RPCs](../src/activation.ts). The [server](../src/server.ts) resolves the primary workspace and delegates filesystem operations to the [host entry](../src/host.ts) on that machine. Only the host reads workspace files. The plugin writes navigation and session state to BB storage. Feedback stays in open tabs or the matching BB draft until the reviewer acts.

| Term | Meaning |
| --- | --- |
| Workspace | The ready primary path on the active environment's host, including a linked worktree. |
| Current session | Attached canonical specs and whole active changes for one thread and workspace. |
| All specs | Supported documents from that workspace, independent of session membership. |
| Annotation | A rendered quote with its original source location and an optional comment. |
| Capability | Product behavior described in a canonical OpenSpec document. |
| Change | An active directory with any subset of proposal, design, tasks and specification deltas. |

## Design decisions

Use DDD terminology and Clean Architecture dependency direction. Apply SOLID, DRY and KISS pragmatically.

- Keep rules for session membership, ordering and annotation validity independent of BB, filesystem APIs and UI state.
- Let application code coordinate discovery, reading and handoff. Introduce a port when a real boundary needs one.
- BB session events and UI, workspace reads, timestamps, persistence and delivery belong in adapters. Translate external failures into explicit outcomes for the application.
- Treat workspace paths, Markdown, annotations and UI inputs as untrusted. Constrain reads to the selected workspace. Keep secrets out of the UI and logs. Keep submission under BB control.

Prefer short methods and cohesive classes with few dependencies. Extract an abstraction when it protects a boundary, makes a test simpler without complicating use, or removes demonstrated duplication. Document material trade-offs in the change design. Drive each scenario with a failing test.

## Package boundaries

- [Server](../src/server.ts) and [app](../src/app.ts) are the composition points for BB registrations. BB supplies the runtime. The package uses SDK 0.6.343, including experimental tab, query, host watch and thread event APIs. Recheck those contracts when changing BB versions.
- [Preferences](../src/preferences.ts) resolves each stored value independently against global defaults. The [BB settings adapter](../src/bb-settings.ts) reads fresh values through the SDK. BB renders and saves the [global preferences](../skills/settings.md). If reading them fails, navigation can still use saved choices and built-in defaults. Automatic attachment pauses until the next successful read. There is no project configuration write.
- [State keys](../src/state-key.ts) encode the state kind, thread, environment, host and workspace root as a tuple. Pass the resolved workspace identity and skip storage when the key is null. Keep keys private because they contain paths. No persistence or workspace access is required to construct them.
- [Messages](../src/messages.ts) owns runtime text and formatting. Register another language factory in the typed resource map. TypeScript checks production factories against English. Missing or blank labels in a partial resource use the English message with regional number formatting. Keep document text and OpenSpec keywords intact when interpolating. Static plugin identity belongs in the BB manifest.

## Panel controls and identity

The [checked book](../assets/book.svg) supplies the standalone BB mask. The app registers the same shape as `openspec-review` for the fixed tab, canonical rows and draft mentions. Inline review buttons reuse the registered component. Keep the two paths in sync. The tab tests compare geometry and verify host sizing and tint.

The [controls](../src/controls.ts) use native buttons, fields, BB theme colors and inset focus outlines. A named group keeps normal Tab navigation. Look up icons in the target BB build before changing names. The SDK harness accepts unknown names that BB can display as a lightning bolt. In BB 0.52.1 the panel uses FileText, Layers, ListTodo and FileDiff for artifacts, ArrowReloadHorizontal for refresh and ChevronsUp and ChevronsDown for folding. Check, Plus, Search, X and the four single chevrons cover membership, find and navigation. Verify selected and inactive tabs, long labels and wrapped controls in both themes in the real shell. DOM tests cannot measure native menu placement or rendered contrast.

## Activation

The [server](../src/server.ts) accepts only thread and environment IDs for activation. It verifies the association, project and active, ready environment before and after each probe. Only the primary path and explicit host from BB are used, including for Git worktrees. Access failures return a generic unavailable status. The activation response contains no paths or diagnostics.

The [host probe](../src/host.ts) checks direct markers in the primary workspace's own `openspec/` folder. Regular `config.yaml` and `config.yml` files qualify regardless of contents. So do `specs/` and `changes/` directories. The probe skips symbolic links and nested projects. It checks for a first entry under each marker directory to distinguish empty roots from potential content. If the host can confirm a marker directory but lacks listing permission, the tab remains available and the catalog can report a partial listing. Directory identity checks reduce races during a snapshot. Document reads independently enforce confinement.

The [app](../src/app.ts) shares a query keyed by thread and environment between the fixed tab and its visibility hook. Each context needs a fresh result, even on a quick return to a cached thread. The server [verifies the primary workspace](../src/watch-reads.ts) and connects watched activation, catalog and document queries to native host subscriptions without polling. A workspace-level watch with ignore patterns for siblings and archive captures root creation and removal. The host filters each coalesced batch again and sends only bounded OpenSpec hints. The server checks host and subscription identity, rechecks on startup and worker loss and releases on last unwatch or retirement. After an unexpected worker exit, automatic reconnection is limited to one attempt until another change arrives. Without a watcher, re-enter the context or use Refresh in the panel. The panel uses a live status region and inherits the BB theme. The visible panel requests the inventory when activation finds entries. Its catalog query revalidates on context entry. Search text and temporary disclosure state belong to the mounted tree.

The host tracks pending registrations so an early unwatch also releases a late subscription. It detaches callbacks before native disposal and keeps any disposal error local. BB owns the underlying resource if disposal fails. The server accepts hints only after confirming the project, host and primary path again. The initial recheck covers changes during registration.

## Catalog discovery

The server checks the thread and primary workspace before and after each catalog call just as it does for activation. The [host walk](../src/discovery.ts) checks metadata under that root and skips links. It counts directory entries visited, including unsupported names. Inaccessible branches, observed replacements and truncation at 20,000 entries can yield a partial inventory. The [classifier](../src/catalog.ts) accepts slash-separated relative paths. A document identity combines the resolved workspace scope with this exact path. Keep the scope private. The app receives relative paths, modification times, optional checklist counts, a completeness flag and scoped navigation. The server strips raw file and change identity digests from the listing.

The [catalog cache](../src/catalog-cache.ts) coalesces up to 1,024 pending paths and drops the baseline on overflow. A host batch above 60,000 serialized bytes signals a rescan. Recheck metadata in the verified scope. The viewer resolves the thread again and validates the supported identity when opening the file. Neither a watcher event nor a previous listing grants permission to read content.

Group by active change name and keep canonical specifications separate. Preserve full capability paths, order artifacts as Proposal, Design, Tasks, Specs and derive each change timestamp from the maximum modification time across those documents. Archives and unrelated files have no effect.

## Catalog navigation

Pass a view's metadata to `groupCatalog` with the selected order, then apply `filterCatalog` to the grouped result. Filtering never changes dates or expands the view's membership. The tree keeps search disclosure separate from remembered collapsed IDs.

The [navigation model](../src/navigation.ts) accepts effective defaults and recovers each field separately. Both views use one tree. If the session read fails, show All specs while retaining the preferred view (initially Current session). Each valid saved field overrides its global default. Mounted navigation stays local when global defaults change.

The server returns navigation with the verified catalog. It derives an opaque key from the navigation tuple and checks it again against the resolved workspace on every save. The key alone grants no access. Writes run in arrival order per key. A returning panel waits for pending writes. The navigation row in BB plugin KV holds only view, sort and collapsed IDs. The 256 KiB row limit can affect exceptionally large collapsed trees. If storage fails, the panel warns and keeps local choices. No search string or document contents are stored.

## Document access

The [file opener](../src/file-opener.ts) delegates unrelated names and non-workspace sources to BB. A live workspace candidate needs a thread, environment and classified relative path. The server verifies any supplied project and host IDs against BB's primary workspace and checks the scope around targeted host discovery. The `resolveFile` RPC returns only the opaque scope ID or unavailability. It skips full inventory and session reconciliation. Verification failure withholds the candidate. A successful lookup still requires independent document access checks.

BB 0.52.1 exposes a file opener as a plugin action tab. Match the plugin ID, opener tab ID, source, relative path and selected key before handing off to the same action as the catalog. Only close that key after acceptance and a second ownership check. A declined handoff or ambiguous preview uses BB's bound original. Remember refused closes only while their tabs remain open to avoid repeated redirects. Line ranges share the one-shot navigation target with fragments. Resolve normalized source offsets in the verified render after bookmark restoration.

The fixed catalog opens a native action tab keyed by its opaque scope and exact relative path. The launcher returns to the catalog. BB owns tab persistence and deduplication. Revalidate the parameters and current thread even for restored tabs.

A visible [document tab](../src/document-tab.ts) requests a snapshot on entry, relevant file or ancestor notifications, reported event loss and manual refresh. Add to Chat requests another snapshot to verify the revision before insertion. A watched query shares a cancellation signal for the current revision. Superseding events and unwatch abort pending reads. The viewer keeps a verified version in mounted state across temporary file I/O failures with a visible warning. Missing files get explicit feedback. Access denial, unverifiable paths and transport errors withhold content. Without native events use Refresh or reopen the tab.

A change of context discards pending responses. The server verifies the scope around the request. The [host reader](../src/read-document.ts) checks directory identities, canonical paths and the opened regular file, using read-only flags and fatal UTF-8 decoding. It rejects observed replacements. Portable Node checks cannot guarantee an atomic snapshot of a concurrently changing directory tree. A content digest identifies the original bytes. The plugin imposes no file size threshold, so memory, runtime and BB transport limits apply.

## Markdown and selections

The [reader](../src/markdown.ts) uses Lezer Markdown with GFM extensions. It builds a fixed set of React elements, never interprets HTML and never loads link or image resources automatically. Unsupported syntax can appear literally. Parser failure falls back to selectable plain text.

Each text span records its start in LF-normalized input. The [selection adapter](../src/selection.ts) uses the actual DOM range and verifies the selected spans against that input. It joins rendered fragments with a newline between blocks and tabs between table cells. The nearest preceding heading supplies the starting section. The original source interval includes any intervening markup. Lines and UTF-16 columns are one-based, offsets are zero-based, and ends are exclusive. CRLF counts as one break and two original code units. Selections stay local to the current revision.

Only document-level, named `### Requirement:` and nested `#### Scenario:` headings open groups. The reader closes each group on a peer or higher heading. Quoted and fenced examples cannot change that structure. The group references the original heading through a viewer-local ID, so repeated names stay distinct without duplicating text.

Delta headings keep their text and use the BB diff, warning and timeline accent colors for a leading rule. Standalone uppercase keywords in prose use the BB accent background and foreground. Each highlighted word has its own source offset. The matcher works within individual Markdown text runs, leaves code alone and treats Unicode letters, marks, numbers and connector punctuation as parts of words.

## Task progress

The [counter](../src/task-progress.ts) visits GFM task markers outside block quotes. Only the first paragraph at the start of a list item can mark a task. Nested items count individually. Fenced and indented code do not produce markers. A document-level second-level heading starts a group that includes deeper subsections until another first- or second-level heading. Positions distinguish repeated titles. Tasks outside groups still count toward the document total.

The viewer reuses its parsed tree and places read-only meters outside the heading text. Selection mapping skips these labels. Percentages round to the nearest whole number. Empty groups and checklists have no meter.

For the catalog the host reads only discovered active Tasks paths through the confined document reader and sends optional counts. A failed read or parse suppresses just that summary. The shared tree keeps change counts during name filtering, including when a matching sibling hides Tasks. A watched catalog keeps one complete inventory for its verified scope in server memory. On a batch the host rechecks affected files and directory subtrees and reads only their checklists. The server replaces these paths and their descendants, including deletions. Entry and manual refresh without pending events, partial baselines, oversized batches, root replacement and lost events trigger full discovery. Large scans include sequential checklist reads. No task text or counts go into navigation storage.

## Document navigation

The viewer uses native disclosures for document headings, keeping requirement and scenario borders and accessible names. The numbered outline uses rendered labels and excludes headings in quotes and lists. Select a heading to open its ancestors and focus it. Use the disclosure or the bulk controls to fold and expand sections.

Use Cmd+F or Ctrl+F inside the viewer, Enter or Shift+Enter to cycle, and Escape to dismiss. The [find control](../src/document-find.ts) handles events only within the viewer. Literal matching includes folded text and crosses inline formatting within a block. Highlight fragments keep source offsets. Find resets on a new revision or when leaving the viewer.

[Internal links](../src/document-link.ts) support inline Markdown destinations, including same-document fragments. Resolve literal parent segments only within openspec/. Decode each segment once and reject embedded separators, encoded dot segments, protocols, absolute paths and queries. The catalog classifier restricts destinations to supported documents. Heading slugs lowercase rendered labels, strip punctuation except hyphens and underscores, join words with hyphens and suffix duplicates starting at -1. Images, autolinks and reference-style destinations stay inactive.

[Reading position](../src/reading-position.ts) stays in app memory per thread, environment, verified scope and relative path. Before replacing the article, capture its scroll offset, folds and up to three nearby block prefixes of at most 100 UTF-16 units each. On revision changes restore against surviving blocks with a preference for nearby occurrences, then clamp. Repeated text or changes within long blocks can shift the result. Unchanged revisions also restore folds. A pending link fragment takes precedence after verification and never enters persisted tab parameters. Explicit close clears the state via BB's close hook. BB excludes tabs with that hook from Reopen closed tab. App reload clears memory, including any entries BB dropped without calling the hook.

## Session membership

The [membership model](../src/session.ts) keeps one entry per canonical path or active change directory. Each entry has a set of confirmed touched paths. Manual attachment leaves this set unchanged. Detach discards the entire entry. The catalog projects members onto verified groups before search, so later siblings appear automatically.

The [tracker](../src/session-tracking.ts) starts with the latest completed item after successful tab activation or a verified session request. BB debounces thread event notifications. They trigger a catch-up even with the panel closed. Session reads and manual actions also drain new completions, in ascending pages of up to 100. The thread queue orders mutations so a detach consumes pending events before removing a member.

With automatic attachment enabled, only completed, successful file additions and updates from this thread can contribute. Check the destination of a move, strip only an exact primary root prefix and intersect classified paths with targeted host discovery. Verify the workspace again before saving. Opening a document, Git operations, messages and filesystem notifications cannot establish an agent edit.

While edit attachment is off, the tracker consumes completion identities for replay protection without verifying or attaching targets. A settings change invalidates active session queries. On re-enable the tracker excludes delayed completions through the server timestamp of the switch.

The checkpoint belongs to a continuous observation of one thread, environment, host and root. Drop it on a history rewrite, compaction, workspace transition, lost history access or restart. Start at the new head because old rows lack environment identity. A fork cannot import its initial history and events at or before thread creation are ineligible. Unsupported providers, shell edits and gaps need manual attachment.

A private BB KV row per opaque scope stores relative member and touch paths, filesystem identity digests and up to 256 recent completion identity digests. Older completion digests spill into pages of 256. The main row publishes the page count after those writes succeed. Only candidate edits require looking through older pages. This adds reads in long sessions but protects both detach and Clear session from replays with new sequence numbers. Clear consumes pending edits and removes members and touches while leaving navigation, draft mentions and files alone. Corrupt or oversized rows can prevent a read or save. The panel offers safe feedback and retry. The catalog displays only members present in the current inventory.

Complete inventories and confirmed empty activations reconcile saved membership in the thread queue. A partial result cannot establish deletion. A supported surviving sibling keeps its whole change attached. The host can supply private digests of device, inode and birth time for each file and active change directory. A unique identity takes precedence over a reused path. A touched file can follow a move within the same attached change and document role. Copies cannot claim a different path by matching content. Hard links, missing creation times and unreliable inode numbers prevent move detection. Ordinary same-path saves retain state. Separate refreshes cannot distinguish every unobserved deletion and replacement, and a move split across complete scans can require reattachment.

[Session storage](../src/session-store.ts) groups all workspaces and replay pages under an opaque thread prefix. On BB deletion the plugin drops tracking, waits for queued work and removes that prefix, retrying once on transient failure. Archiving only stops tracking. Cleanup depends on event delivery and available storage. A scope-only row from an earlier development build migrates on first verified access. An unvisited legacy digest has no recoverable thread identifier.

## Local review annotations

The [selection controls](../src/review.ts) offer plain Copy and Add to chat beside a verified selection. Add to chat or Alt+Enter opens the same optional comment field used by the document and composer. The [popup](../src/review-popup.ts) tracks the anchor while scrolling and resizing. Confirm Add to append one pill. Without a matching thread composer, Keep locally marks the passage. Saving blank feedback keeps the quote. The viewer never submits messages or modifies the document.

Each [annotation](../src/annotation.ts) has its own UUID and retains the complete selection plus the verified thread, environment, opaque scope and relative path. The viewer projects endpoints back to LF-normalized offsets and splits rendered runs at find and annotation boundaries. A sweep records the covering IDs at each boundary, excluding folded gaps. A solid underline distinguishes the current note from the dotted marks on other passages.

[Passage interactions](../src/review-passage.ts) use the marked fragment under the pointer or keyboard focus. For two overlapping reviews, either outer segment identifies just one review. The shared segment previews both in document order with existing review order breaking ties. Activating that segment opens a chooser in the same order. Link, disclosure and selection gestures keep their native actions. The annotation arrows also reach reviews on those controls.

Local notes and the open editor share the reading position's lifetime and scope. [Reconciliation](../src/reconcile.ts) follows exact rendered quotes that occur just once in both revisions. The viewer maps rendered runs back to original UTF-16 points. The inline entry retains the original location and section and adds a current path and range when relocated. Selections with folded gaps lack uniqueness evidence.

On opening a supported destination, the viewer can match an unsent entry or move local feedback from another open tab by file identity. The host hashes device, inode and creation time for a single-link regular file. The server scopes that digest to the verified thread and workspace. The token grants no access. Filesystems without reliable birth times or stable inodes, copy-and-delete moves and hard links can prevent recognition. Same-path saves still use the revision and quote. Closing the tab or reloading BB discards the notes. Memory use grows with the retained text.

## BB review handoff

The [composer adapter](../src/chat.ts) checks the active thread composer, environment, stable key, mounted lifetime and submission state around a fresh scoped document read. A changed revision prevents insertion. End insertion preserves selected text. BB owns draft persistence, submission, queuing and retries.

SDK 0.6.343 supplies only the item ID to [mention resolution](../src/review-marker.ts). Search is empty. The book pill uses a short quote label. Its versioned snapshot supplies the agent context directly. Legacy IDs resolve only to a generic explanation. No server record, tool invocation or private lookup is involved.

The [composer controls](../src/review-composer.ts) validate the current mention under the pointer or keyboard focus. Each pill opens its own editor even when the source document is closed. A [rich paste](../src/review-paste.ts) gives each complete copied snapshot a fresh identity. Plain text carries no hidden context. Foreign snapshots remain editable in their destination without projecting onto unrelated files or changing session membership.

The [draft adapter](../src/draft-review.ts) validates older v1 and v2 JSON entries and v3 [readable lines](../src/review-line.ts) together with their markers. Relocation keeps the legacy format. Explicitly saving one edit converts just that entry to a pill. Removing a legacy marker alone leaves sendable plain text. Removing a new pill removes the whole review. BB draft and message limits apply.

The viewer projects complete matching entries onto the verified document. It updates a unique unchanged entry through a synchronous draft replacement and shifts later UTF-16 mention ranges. A conflict leaves the draft alone.

With review attachment enabled, an explicit review action after insertion verifies the relative path with targeted discovery and adds it to the same touched set as confirmed edits. It attaches the whole active change or canonical spec once. Removing draft content or submitting it does not detach anything. A failed attachment can be retried independently.

When a passage is missing, changed or ambiguous, the viewer drops the highlight and flags its original context as outdated. Confirm Add outdated quote to Chat to append that context. A missing file still permits this action after a second verified missing result. There is no session attachment for a missing file. An unavailable workspace hides the feedback and cannot confirm the action. Complete matching draft entries are refreshed while the verified viewer is open. Check the visible context before sending from another surface.

[Submission handling](../src/submission.ts) keeps observed in-flight reviews in open tab memory per composer key. The SDK signals local acceptance including queued sends. The native draft remains the source of truth for restored entries. If BB removes a review during an observed submission without confirmation, check chat and the queue before choosing Restore to draft. The plugin cannot observe a submission that happens entirely offscreen or distinguish failure from a missed confirmation during navigation. Recovery never sends automatically and ends when the document tab closes or BB reloads.

### Portable review snapshots

Each v4 mention ID contains a URL-safe base64 snapshot of the review, including the comment when present, source coordinates, opaque scope and revision. It is user content. Copying rich text transfers the entire context, including details hidden by the short label. Encoding is reversible. Never log the ID. The resolver validates the bounded snapshot as untrusted input and formats only its supplied fields. It performs no private lookup or workspace read. For example, a quote alone can resolve to the following agent context.

```text
OpenSpec review: "openspec/specs/a/spec.md" 1:1–1:5 · Section: "Sync" · Quote: "word"
```

See the [development guide](https://github.com/SunnyDayDev/bb-openspec/blob/main/docs/development.md#portable-review-checks) for the limit and test procedure.
