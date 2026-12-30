# document-viewer Specification

## Purpose

Let reviewers read a verified OpenSpec document in BB and identify selected passages in its original source.

## Requirements

### Requirement: Open native document tabs

The plugin SHALL open one closable native BB tab per supported file in a thread workspace while keeping the fixed catalog accessible.

#### Scenario: Open and return

- **WHEN** a reviewer opens a document again
- **THEN** BB focuses the existing instance or opens it again after closure
- **AND** different files and workspaces have distinct identities with change or specification context in the title

#### Scenario: Choose a document from the launcher

- **WHEN** a reviewer invokes the document launcher in a qualifying workspace
- **THEN** it brings up the catalog to choose a file and is hidden when the workspace does not qualify

#### Scenario: Opening fails

- **WHEN** BB declines the open request
- **THEN** the catalog remains usable and reports the failure without private diagnostics

### Requirement: Verify document access

The viewer SHALL read only the requested supported regular file under the current ready thread workspace and recheck access on return and while visible.

#### Scenario: Read a document

- **WHEN** a valid document tab becomes visible
- **THEN** it announces loading and shows the complete UTF-8 snapshot with a content revision, including large documents without a plugin size cutoff

#### Scenario: Invalid or stale identity

- **WHEN** persisted parameters are invalid, a path is unsupported or traverses a symbolic link, or the thread or workspace differs before or during a read
- **THEN** the viewer withholds content and cannot substitute another document or a late result

#### Scenario: Document disappears or cannot be read

- **WHEN** a recheck confirms the file or a parent has disappeared
- **THEN** only that tab replaces its contents with explicit missing document feedback and offers retry
- **AND** it recovers when the same document becomes readable again

#### Scenario: Temporary failure

- **WHEN** a temporary file read fails within the same verified scope
- **THEN** the viewer marks an existing snapshot as stale until successful retry or refresh, or shows unavailability if none exists
- **AND** unsafe paths or failed workspace verification withhold all content and errors omit private details

### Requirement: Render inert Markdown

The viewer SHALL display selectable read-only Markdown without loading resources, executing markup or modifying workspace files.

#### Scenario: Review structured text

- **WHEN** a document contains headings, Unicode, tables, lists, task lists, code or inline formatting
- **THEN** it preserves those structures and task states without editable controls

#### Scenario: Untrusted or unusual syntax

- **WHEN** the document contains HTML, links, images or unrecognized syntax
- **THEN** markup and unknown syntax remain inert, links and images provide readable text without automatic navigation or resource requests
- **AND** if Markdown processing fails the document remains readable as plain text

### Requirement: Locate rendered selections

The viewer SHALL resolve a nonempty selection to its rendered quote, original Markdown range, starting section if present and content revision. Lines and UTF-16 columns are one-based with an exclusive end.

#### Scenario: Repeated and formatted passages

- **WHEN** the reviewer selects part of a repeated phrase, formatted passage, list, table or code block
- **THEN** the location refers to that exact occurrence and shows the source coordinates

#### Scenario: Multiline and Unicode selections

- **WHEN** a selection spans lines, blocks or inline boundaries with Unicode or CRLF
- **THEN** both endpoints refer to the original source, including hidden Markdown between them, with each CRLF counted as one line break

#### Scenario: Unresolvable or expired selection

- **WHEN** the selection is empty, crosses tabs, cannot be mapped reliably or its snapshot is replaced
- **THEN** the viewer clears the location without guessing from matching text

### Requirement: Group requirements and scenarios

The viewer SHALL visually group each document-level `### Requirement: <name>` and nest its `#### Scenario: <name>` groups, using the original headings as accessible names. Each group ends at the next document heading of equal or higher rank or at the end of the document.

#### Scenario: Read and select across nested scenarios

- **WHEN** a reviewer reads a requirement with multiple scenarios and selects across them
- **THEN** the groups keep headings and bodies in source order with no extra copyable labels
- **AND** the quote, starting section and original source coordinates still identify the selected passage

#### Scenario: Preserve ordinary sections

- **WHEN** a heading is unnamed, unfamiliar, quoted, inside an example or a scenario outside a requirement
- **THEN** it remains readable Markdown without starting a requirement or scenario group
- **AND** an ordinary peer heading ends the preceding group

### Requirement: Distinguish OpenSpec delta headings

The viewer SHALL accent document-level second-level headings for ADDED Requirements in green, MODIFIED Requirements in amber, REMOVED Requirements in red and RENAMED Requirements in blue using the BB theme.

#### Scenario: Read changes without relying on color

- **WHEN** a reviewer scans the four delta headings
- **THEN** each carries its corresponding accent and keeps its selectable, accessible operation label

#### Scenario: Avoid false delta labels

- **WHEN** the same words appear in prose, a different heading level, a quoted example or a longer heading
- **THEN** they receive no delta accent

### Requirement: Emphasize OpenSpec keywords

The viewer SHALL use BB theme styling to highlight standalone uppercase SHALL, MUST, GIVEN, WHEN, THEN and AND in Markdown prose, including formatted text.

#### Scenario: Select highlighted text

- **WHEN** a reviewer selects through keywords in prose and formatted steps
- **THEN** the highlighted words retain their spelling, surrounding whitespace and original source mapping

#### Scenario: Keep code and unrelated words unchanged

- **WHEN** keywords occur in inline, indented or fenced code, within larger words or identifiers, or in a different case
- **THEN** they remain readable without keyword highlighting

### Requirement: Summarize read-only Tasks

The viewer SHALL show completed and total counts and the nearest whole percentage for an active Tasks document and each nonempty group under a document-level second-level heading. A first- or second-level heading ends the previous group.

#### Scenario: Review task groups

- **WHEN** a Tasks snapshot contains checked and unchecked Markdown list items, including nested items, repeated labels and tasks outside groups
- **THEN** each item counts once overall and once in its enclosing group if present, with both lowercase and uppercase checks counted as done
- **AND** checkboxes remain disabled and selections across groups keep their source text and coordinates without progress labels

#### Scenario: Continue a list item

- **WHEN** a later paragraph within a list item starts with a checkbox marker
- **THEN** the marker stays selectable text and only a marker at the start of the item creates a checkbox and contributes to progress

#### Scenario: Exclude examples and empty groups

- **WHEN** a group or document contains only prose, quoted examples, code or invalid markers
- **THEN** it contributes no tasks and has no progress label, while a real list with only unchecked tasks shows zero percent

#### Scenario: Limit progress to the current checklist

- **WHEN** the reviewer opens another kind of document containing checkboxes or a saved Tasks snapshot replaces the previous one
- **THEN** other document kinds show no progress and Tasks shows only the latest verified counts, dropping them if no items remain

### Requirement: Navigate sections

The viewer SHALL offer keyboard-accessible outline jumps and individual and collective folding of document sections.

#### Scenario: Jump through folded sections

- **WHEN** the reviewer folds a section or all sections and chooses a nested heading in the outline
- **THEN** the destination and its ancestors expand, the heading receives focus and unrelated folds remain until expanded individually or together

#### Scenario: Distinguish headings

- **WHEN** titles repeat or heading examples occur inside quotes or code
- **THEN** the outline targets each real document heading separately in order and excludes examples

### Requirement: Find rendered text

The viewer SHALL offer local case-insensitive literal search with highlighted results and wrapped previous and next navigation.

#### Scenario: Find through formatting and folds

- **WHEN** the reviewer invokes Cmd+F or Ctrl+F inside the viewer and searches for a phrase
- **THEN** matches include text across inline formatting, the active result is revealed and the current and total counts are announced
- **AND** Enter and Shift+Enter move forward and backward without losing search focus or source mapping

#### Scenario: Absent matches and shortcut boundaries

- **WHEN** the query has no matches, is cleared or the reviewer dismisses find
- **THEN** no stale highlights remain and a nonempty miss reports no matches
- **AND** shortcuts outside the viewer and unrelated key combinations keep their native behavior

### Requirement: Follow internal references

The viewer SHALL follow explicit inline Markdown links only within the current verified OpenSpec scope.

#### Scenario: Reveal an anchor

- **WHEN** the reviewer activates a heading fragment in the current document
- **THEN** the viewer reveals and focuses the matching heading, distinguishing repeated slugs by numeric suffix

#### Scenario: Open a relative document

- **WHEN** a relative destination resolves to another supported document with an optional heading fragment
- **THEN** it uses the same native tab identity as the catalog and reveals the requested heading after successful access

#### Scenario: Reject invalid or unavailable targets

- **WHEN** a destination uses a protocol, absolute path, malformed encoding, traversal outside OpenSpec or unsupported file
- **THEN** navigation is refused without accessing the target and the reviewer receives feedback
- **AND** missing headings, declined opens and inaccessible documents give safe feedback without private diagnostics

### Requirement: Keep the reading position

The viewer SHALL remember reading position independently per open document in its thread workspace.

#### Scenario: Return and close

- **WHEN** the reviewer switches tabs and returns to a verified document
- **THEN** the tab restores its position without sharing it with another context and closing the tab clears it

#### Scenario: Reconcile changed content

- **WHEN** earlier content changes or the document shrinks
- **THEN** the viewer retains nearby surviving content where possible and otherwise clamps the position to the available range

### Requirement: Refresh visible documents on demand

The viewer SHALL refresh a visible document on affected notifications, reported event loss, entry or manual retry, without polling.

#### Scenario: Follow a save

- **WHEN** a visible document or its parent is replaced
- **THEN** the tab reads the current verified revision and retains the reading position where possible without rereading unaffected siblings

#### Scenario: Superseded or hidden read

- **WHEN** another relevant notification arrives during a read or a reviewer leaves the tab
- **THEN** obsolete work is cancelled and a late response cannot replace the current document

#### Scenario: Watcher unavailable

- **WHEN** monitoring is unavailable
- **THEN** reopening the viewer and keyboard-accessible manual refresh still request current content

### Requirement: Navigate with compact controls

The viewer SHALL group outline, folding, find and refresh controls in a wrapping, theme-aware area with visible keyboard focus and names and tooltips for icon actions.

#### Scenario: Review headings

- **WHEN** a reviewer opens a structured document
- **THEN** the outline shares the available width with compact folding and search actions and keyboard focus is visible on the article, disclosures and links

#### Scenario: Find without headings

- **WHEN** a narrow viewer has no outline and a search has no results
- **THEN** find remains available, match navigation is disabled, the miss is announced and closing find returns focus to the article

### Requirement: Open project documents from the BB side panel

When BB selects OpenSpec for a live workspace file, the plugin SHALL open the existing read-only document viewer directly for supported files in the current thread's verified primary workspace. Opening alone SHALL leave Current session membership and touch markers unchanged.

#### Scenario: Follow a specification link

- **WHEN** a reviewer follows a chat link to `openspec/specs/payments/cards/spec.md` or `openspec/changes/refund/specs/payments/cards/spec.md`
- **THEN** the side panel shows the requested canonical specification or delta with its own title, navigation, annotations and Add to Chat
- **AND** the reviewer need not open the catalog or attach the document first

#### Scenario: Select a change artifact

- **WHEN** a reviewer selects `proposal.md`, `design.md` or `tasks.md` directly under an active change in BB's file picker
- **THEN** the same viewer opens the chosen artifact even if it is the only file in that change
- **AND** opening it neither attaches the change nor marks any document as touched

#### Scenario: Return through another entry point

- **WHEN** a reviewer opens the same file without a line target through a file link, the catalog or an internal document link without a fragment, in any order
- **THEN** one review tab remains for the document with its reading position and local notes intact and no extra file preview left by a successful handoff
- **AND** the same relative path in another worktree has independent review state

### Requirement: Respect BB file routing and workspace boundaries

The plugin SHALL limit its file opener to the four supported filenames, respect BB's opener selection and verify the source and exact document path before opening a review tab.

#### Scenario: Recognize an unrelated file

- **WHEN** BB invokes OpenSpec for `docs/tasks.md`, `openspec/changes/archive/refund/design.md`, `packages/app/openspec/specs/a/spec.md` or a case variant outside the supported paths
- **THEN** BB's built-in preview handles the request without an OpenSpec document read or review tab

#### Scenario: Leave other file choices alone

- **WHEN** a reviewer chooses BB's preview or another opener, opens a different filename such as `README.md`, or views a diff or historical revision
- **THEN** OpenSpec does not redirect that view or change the reviewer's opener preferences

#### Scenario: Source does not identify a thread workspace

- **WHEN** BB supplies a host file, thread storage file or a source without a thread or environment
- **THEN** the built-in preview remains responsible for that source and OpenSpec never substitutes a file from the active workspace

#### Scenario: Reject an unsafe or unverified candidate

- **WHEN** a candidate traverses a symbolic link, contains traversal segments, has a conflicting project or host, or workspace verification fails
- **THEN** OpenSpec withholds the document and shows generic availability feedback without private diagnostics or an alternative read of the candidate

#### Scenario: Leave during verification

- **WHEN** the reviewer switches files, threads or workspaces or closes the preview while verification is pending
- **THEN** a late result cannot open a document, close a different tab or take focus from the new view

#### Scenario: BB declines the handoff

- **WHEN** BB cannot open the verified document tab or the initiating preview cannot be identified safely
- **THEN** the original file preview remains available without repeated redirects or closing another tab

#### Scenario: Cleanup fails after opening

- **WHEN** BB accepts the review tab but refuses to close the initiating preview
- **THEN** the review tab remains usable and returning to the leftover preview shows the original file without another automatic redirect

### Requirement: Honor line targets from BB

The viewer SHALL reveal the latest requested source line or inclusive line range in the verified document without discarding local review state.

#### Scenario: Follow a targeted link again

- **WHEN** a reviewer follows a link to lines inside a folded section, scrolls away and follows the same link again
- **THEN** each request reveals the mapped passage, expanding the necessary sections while retaining local feedback

#### Scenario: Target cannot be mapped

- **WHEN** the requested range falls outside the current document or has no reliable rendered location
- **THEN** the document stays readable and the viewer reports that the location is unavailable without selecting an unrelated passage
