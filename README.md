# OpenSpec for BB

Review active OpenSpec changes and canonical specifications in your BB thread’s worktree. Select a passage and add it to the current chat draft with its source location and an optional comment. The plugin never edits workspace files or sends messages.

## Install

Use a running BB with its CLI. Check `bb --version` and `bb plugin list` first. The minimum versions are BB 0.52.1 and its plugin SDK 0.6.343, the pair tested here. The interface is in English. You don't need the OpenSpec CLI.

With Git available, run this once to track the latest commit on the default branch (`main`). It can include changes ahead of the latest release. Plugins run with full trust. Check the owner and repository before confirming.

```sh
bb plugin install https://github.com/SunnyDayDev/bb-openspec
```

For **stable releases only**, use this alternative on first install. The quoted `*` tracks compatible release tags across versions, including major upgrades.

```sh
bb plugin install 'git:https://github.com/SunnyDayDev/bb-openspec@*'
```

Check that `openspec` is running with `bb plugin list`. BB builds from source. Allow npm registry access for dependencies and BB's first-use build toolchain (esbuild and Tailwind), even with a [local archive](#local-archive).

## Update

For either Git install above, save any tab-only notes before updating. Check the available changes, then update OpenSpec in place.

```sh
bb plugin outdated
bb plugin update openspec
```

Review the proposed revision before confirming. Use `bb plugin source openspec` to see the saved source and active commit. The short URL resolves to `@HEAD`. The stable option shows `range: *` and a tag.

**Already pinned to a tag?** If the requested source ends in an exact tag such as `@v0.1.0`, BB 0.52.1 reports `pinned`. Neither reinstalling over it nor `update --range` can switch it to tracking. You can stay on that version. To switch, first save local notes and record your preferences and session attachments. A one-time `bb plugin remove openspec` **deletes plugin settings and stored data**. Then choose one [install command](#install) above. Subsequent updates use `bb plugin update openspec`.

## Local archive

For a local installation, download the plugin tarball (`bb-plugin-openspec-<version>.tar.gz`) and `SHA256SUMS` from the same [GitHub release](https://github.com/SunnyDayDev/bb-openspec/releases) into a new empty permanent directory. Run the following commands in that directory with Node.js 24 and npm.

```sh
shasum -a 256 -c SHA256SUMS &&
  tar -xzf bb-plugin-openspec-*.tar.gz &&
  cd bb-plugin-openspec-*/ &&
  npm ci --omit=dev --ignore-scripts &&
  bb plugin install "$PWD"
```

On Linux you can substitute `sha256sum -c SHA256SUMS`. Keep the extracted directory in place. Local installs do not track Git updates. To upgrade, repeat these steps in a new directory. BB switches the local path and keeps your settings. If the build fails, check registry access and runtime dependencies. Use `bb plugin doctor .` in the source directory to check the manifest and imports.

## Find a document

Open a thread with a ready primary workspace. Its **OpenSpec** tab appears when the root `openspec/` contains a regular `config.yaml` or `config.yml` (even malformed), or a `specs/` or `changes/` directory (even empty). BB checks that worktree on its host. Nested projects, symlinks and installed tools alone don't qualify.

1. Start in **Current session**. Choose **Browse All specs** to see the available active changes and canonical specs, including incomplete changes and nested capabilities.
2. Use **Search specs** to match change names, capability paths or filenames regardless of case. Clear the query to restore collapsed groups. Sort by date or name in either direction. A change uses its latest document date.
3. Click a document or press Enter on its row to open or focus a read-only tab. Use the outline, fold sections or follow inline links to headings and supported documents. Press Cmd+F or Ctrl+F inside the viewer, Enter or Shift+Enter to cycle through matches and Escape to close find.

The catalog lists `specs/**/spec.md`, `changes/*/{proposal,design,tasks}.md` and `changes/*/specs/**/spec.md` under `openspec/`, excluding `changes/archive/`. It reads active checklists for progress. The viewer reads UTF-8 Markdown on demand. HTML stays inert and images and external links load no resources.

Follow a workspace file link in chat or select the file in BB's side-panel picker to open the same review tab directly. Reopening keeps local notes and reading position without attaching anything to Current session. A link to source lines reveals the mapped passage through folded sections. If the lines are missing or have no visible text, the reader reports that the location is unavailable.

BB matches `spec.md`, `proposal.md`, `design.md` and `tasks.md` by filename before considering Markdown extensions. Choose a default per name under **Settings → Files → File openers** or use **Open with** for one file. When BB selects OpenSpec for an unrelated file such as `docs/tasks.md`, the built-in preview handles it even if another plugin handles Markdown. Files such as `README.md` keep their usual opener.

## Review a passage

1. Select text to show **Copy** and **Add to chat** beside the passage. Copy puts just the rendered text on the clipboard. Choose Add to chat or press Alt+Enter to open the editor. Add a comment by typing or with BB dictation when available, or leave it empty. Desktop Enter confirms, Shift+Enter inserts a line and Escape cancels. On touch keyboards use the confirmation button. If chat is unavailable, **Keep locally** retains a note only until you close the document or reload BB.
2. Confirm **Add** to append a single book pill to your draft. Each pill carries the full rendered quote, optional comment, relative path, original range and section if available. You can collect several quotes and type one question after them. Lines and UTF-16 columns start at one and the end is exclusive.
3. Use the annotation arrows, **Edit** or **Delete** to manage unsent feedback. Deleting a new pill removes the review. For older drafts, delete the whole review line. Removing a legacy marker alone leaves sendable text. Saving an edit upgrades just that entry. Check the draft for sensitive content before sending through BB.

Hover over underlined text or focus it with Tab to preview feedback. Click the text or press Enter or Space to edit it. If two quotes overlap, the shared words show both reviews in order. Choose one to edit or press Escape to leave them unchanged. Selecting text across an underline still lets you start a new review. Use the annotation arrows for marks on links and headings.

Hover over a draft pill or focus its review button to inspect the full quote, any comment and the source. Click the pill to edit, even with its document closed. Save an empty comment to keep just the quote. Delete removes that review.

Rich copy and paste between BB chat drafts carries an independently editable snapshot. Changes to the original leave the copy intact. In a different thread the snapshot supplies context without attaching a document or granting access to the original workspace. Plain text paste of a label carries no review data.

While the verified viewer is open, a unique unchanged quote can follow edits. Check **Current** for its new location. Missing, changed or ambiguous passages can become **Outdated**. Use **Add outdated quote to Chat** only if you mean to share the original. If submission is unconfirmed, check chat and the queue before using **Restore to draft…**. Queued messages count as accepted. The viewer can miss confirmations while offscreen.

## Manage the session

In **All specs**, press plus to attach one canonical spec or a whole change, including later siblings. Press the check mark to detach. Opening alone never attaches. **Touched** marks only files with confirmed agent edits or feedback added to chat. Removing or sending a review leaves membership intact. **Clear session** removes all attachments and marks, even filtered ones, and leaves files and drafts intact.

In **Settings → OpenSpec**, the [global defaults](skills/settings.md) are **Current session**, **Newest first** and automatic attachment on both agent edits and reviews. Switch either off independently. Tracking starts when BB detects OpenSpec. Existing attachments survive restarts. Earlier edits, shell edits and changes during tracking gaps or from unsupported providers can be missed. Attach missing items manually.

BB stores session paths, identity and replay data, view, sort and collapsed groups per thread and workspace across restarts. Saved choices override global defaults. Search stays in the panel. The plugin keeps no separate review history. BB manages drafts and sent messages. Treat the pill and its encoded identifier as sensitive. They contain the review itself. Earlier marker IDs still resolve only to an explanation.

## Recover or remove

- Native file notifications refresh visible content. If updates stop, use **Refresh** or reopen the tab. If the tab is hidden, check the primary root and permissions and re-enter the thread. Reopen closed documents from the catalog.
- A scan can be incomplete after access errors or 20,000 directory entries. A failed checklist read can hide progress. A temporary read error may leave a labeled older snapshot. Missing files and unverified access hide the text. Large files remain subject to memory and BB transport limits.
- If session storage fails, browse **All specs** and use **Retry session**. Very large trees may exceed BB storage limits. If attachment fails after insertion, use **Retry attachment** without adding the quote again.
- Run `bb plugin reload openspec` to reload or `bb plugin remove openspec` to uninstall and delete plugin settings and stored data. Save local notes first. Local source directories remain on disk. Check BB drafts separately.

See the [changelog](CHANGELOG.md), [architecture](docs/architecture.md) and [contributor guides](https://github.com/SunnyDayDev/bb-openspec/tree/main/docs).
