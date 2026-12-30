# Spec Delta

## ADDED Requirements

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
