# Tasks

Work through each scenario with a failing test, the smallest passing change and focused regressions before moving to the next scenario.

## 1. Select the right files

- [ ] 1.1 Register the four filenames in the app. Assert the exact filename set and empty extension list in the SDK app harness. Verify in BB that a selected opener receives a file tab with an identifiable key and that an explicit built-in choice wins.
- [ ] 1.2 Delegate unrelated paths and unsupported sources to the bound preview. In panel tests assert a single preview and no plugin reads for archives, nested projects, case variants, host files, thread storage and incomplete context.
- [ ] 1.3 Document the per-name settings and Markdown opener precedence in README.md. Check the example with an unrelated `docs/tasks.md` and an unaffected `README.md`.

## 2. Verify a workspace document

- [ ] 2.1 Add a scoped lookup for a known canonical file. In server tests assert an exact targeted host request, an opaque result and no full inventory or session mutation.
- [ ] 2.2 Enforce valid relative paths and matching project, host and environment. Verify traversal and mismatched inputs cannot trigger a document read in app and server tests.
- [ ] 2.3 Require verified regular files. Exercise symlinks, missing files, host failure and a replaced root through host and server tests. Assert generic feedback without fallback reads in the panel.
- [ ] 2.4 Update docs/architecture.md to describe the verification boundary. Check the documented lookup against the request and response schemas.

## 3. Reuse the review tab

- [ ] 3.1 Hand off verified specification links through the existing document action. In tab tests check distinct canonical and delta keys, matching catalog titles and closure of only the initiating preview after acceptance.
- [ ] 3.2 Verify each active artifact opens even in an incomplete change. Assert normal Tasks progress and unchanged session membership and touches.
- [ ] 3.3 Test returning through the catalog, a file link and an internal link. Verify one tab retains position and local feedback, with isolated state after a worktree switch and fresh state after close.
- [ ] 3.4 Cancel superseded opens. Delay a lookup in panel tests and verify switching context, selecting another file or closing the preview cannot cause a late focus or close.
- [ ] 3.5 Handle ambiguous tab identity, declined opens and refused cleanup. Simulate each in the panel harness and verify a usable preview without loops or unrelated tab closures.
- [ ] 3.6 Update the README opening instructions and document tab ownership in docs/architecture.md. Check the instructions against a chat link and a file picker open in BB.

## 4. Honor source locations

- [ ] 4.1 Route a line or inclusive range to the verified reader. Test repeated identical targets, folded passages and preserved local feedback in the tab and Markdown suites.
- [ ] 4.2 Handle superseded and unmappable ranges. Assert only the latest target applies, invalid targets give accessible feedback and ordinary returns still restore bookmarks. Document these outcomes in README.md.

## 5. Verify the integrated change

- [ ] 5.1 In BB, open a linked specification and each artifact from the picker, revisit from the catalog and confirm one review tab, working Add to Chat and preserved line navigation. Check explicit opener overrides, unrelated files, diffs and revision previews.
- [ ] 5.2 Reconcile every delta scenario with test or live evidence. Run `npm run spec:check`, `npm run ci:check` and `git diff --check` and resolve any failures.

## Workflow follow-up

- After review and fixes, sync the viewer delta, archive the change, update the capability index and validate the final specs.
