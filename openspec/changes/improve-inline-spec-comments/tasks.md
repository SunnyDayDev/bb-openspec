# Tasks

Work one scenario at a time. Observe the expected failing test, implement the smallest fix, then rerun the affected regressions before checking off a task.

## 1. Prove the BB handoff

- [x] 1.1 Exercise a synthetic OpenSpec pill in isolated BB Desktop and Web. Record native label, clipboard round trip, mixed paste, undo, reload and payload boundaries in the development guide. Verify pasted occurrences can receive distinct identities.
- [x] 1.2 Add a versioned snapshot codec. Verify exact round trips in draft tests for Unicode, whitespace, delimiters, ranges, sections, folded selections and changed locations.
- [x] 1.3 Reject invalid paths, spans, states, blank quotes, unknown versions and oversized snapshots. Verify safe errors with boundary fixtures and no content in diagnostics.
- [x] 1.4 Resolve complete snapshots into clearly delimited agent context. Verify server tests for exact optional comments, omission of empty fields, empty search, generic legacy resolution, invalid input and zero private lookups.
- [x] 1.5 Document the portable data and exposure boundary in the architecture guide. Check the example against a decoded fixture and inspect synthetic host logs for leaked payloads.

## 2. Prepare comments beside the selection

- [ ] 2.1 Place Copy and Add to chat beside valid selections. Verify dismissal on clearing or revision change, Alt+Enter, exact clipboard text and recovery from clipboard failure in viewer tests.
- [ ] 2.2 Anchor and focus the editor while keeping the passage highlighted. Verify multiline positioning, scrolling, edge flipping, resize and loss of the anchor with controlled geometry and a narrow browser viewport.
- [ ] 2.3 Keep comments optional for Add, Save and Keep locally. Test immediate Add, whitespace-only input as absent, literal nonblank input, local lifetime, retry and cancellation.
- [ ] 2.4 Support desktop Enter, Shift+Enter, Escape and focus return. Verify modified shortcuts, composition and touch Return cannot accidentally confirm or cancel.
- [ ] 2.5 Connect optional BB dictation and verify typed input, recording, transcript editing and unavailable voice controls in the editor harness.
- [ ] 2.6 Update English messages and the README selection walkthrough. Check the optional field label, fallback messages and documented keyboard and local-only paths.

## 3. Replace new review lines with atomic pills

- [ ] 3.1 Append one book pill after fresh scope and revision checks. Verify the sharing notice, preserved selection, draft text, mentions, attachments, session attachment and no automatic send in tab tests.
- [ ] 3.2 Implement targeted replacement and deletion. Check UTF-16 shifts and prove concurrent changes, duplicate IDs, submission or composer switches cannot overwrite any entry.
- [ ] 3.3 Restore mixed v1–v4 drafts. Test quote-only entries, incomplete legacy pairs, marker-only deletion, automatic relocation and conversion of only the explicitly saved pair.
- [ ] 3.4 Preserve source projection, unique moves and outdated handoff. Test repeated passages, folded gaps, file deletion, unsafe scope and failed reconciliation without partial draft changes.
- [ ] 3.5 Update draft and privacy guidance in the README. Check the documented new and legacy deletion results against the mixed draft fixtures.

## 4. Copy and edit from the composer

- [ ] 4.1 Import a rich paste with a fresh identity per occurrence. Test independent quote-only copies, two composers, repeated paste, mixed text, surrounding mentions, independent edits, deletion and restoration after reload.
- [ ] 4.2 Keep foreign snapshots detached. Verify identical paths in another workspace or thread cannot cause a read, highlight, attachment or touch. Check plain text and invalid paste recovery.
- [ ] 4.3 Add hover and keyboard previews beside the exact pill. Verify full context, quote-only previews without empty comment blocks, long quotes, visible source emphasis, foreign and outdated states and no interception of unrelated pills.
- [ ] 4.4 Open the shared editor at the invoked pending pill. Test direct targeting with equal labels, closed tabs, adding and clearing a comment on the same pill, Cancel, Delete, focus return, composer loss and listener cleanup.
- [ ] 4.5 Document rich copy, plain Copy and the privacy implications in the README. Verify the instructions by editing the original after pasting into a second isolated draft.

## 5. Inspect and choose marked passages

- [ ] 5.1 Track covering review IDs by rendered segment. Verify exact boundaries across formatting, folds, identical quotes, search matches and partial overlaps in Markdown tests.
- [ ] 5.2 Preview each covering review once on hover or keyboard focus. Test mixed quote-only and commented entries, stable ordering, dismissal, unmarked text and preservation of active input.
- [ ] 5.3 Open one editor directly or show an accessible chooser for overlapping comments. Verify adding text to a quote, clearing it while retaining the highlight, cancellation and separate deletion for local and pending reviews.
- [ ] 5.4 Preserve text dragging, links, disclosures and find navigation. Verify no accidental editor and no content shift in interaction tests.
- [ ] 5.5 Document overlap navigation and the shared editor in the README and architecture guide. Check the examples using two intersecting passages.

## 6. Verify the integrated workflow

- [ ] 6.1 Exercise cancellation, failure, immediate acceptance, queue return and retry in the submission harness. Confirm that only the attempted reviews retire and independent copies survive.
- [ ] 6.2 Repeat the full selection, preview, edit, paste, restore and delete sequence in isolated BB with synthetic documents, both themes, narrow widths and keyboard navigation. Compare previews with resolved agent context for several quotes and one shared question using a test provider.
- [ ] 6.3 Run `npm run spec:check`, `npm run ci:check` and `git diff --check`. Reconcile every scenario against tests or recorded manual observations and inspect new files for sensitive data.

## Workflow follow-up

- After review, sync the delta, align the capability purpose and index with optional comments and portable pills, archive the change and validate the final specifications.
