# bb-openspec

A BB plugin for OpenSpec review. The native **OpenSpec** thread tab appears when the primary workspace contains an `openspec/` folder with at least one of these markers.

- A regular `config.yaml` or `config.yml` file, even if the YAML is malformed
- A `specs/` or `changes/` directory, even if empty

BB checks the current worktree on its own host. Nested projects, symlinks in place of markers and installed tooling alone do not qualify. No OpenSpec CLI is required.

## Current session and All specs

The catalog starts in **Current session**. Use **Browse All specs** or switch to **All specs** to add documents. Press the plus beside a canonical specification or change. A check mark means it is attached. Press the check mark to detach. Opening a document leaves membership unchanged.

When BB confirms that the agent created or edited a supported file in this thread, **Current session** adds its specification or whole change. **Touched** marks just the edited documents. A change includes new siblings discovered later. Manual attachment leaves them unmarked. Detach removes the marks too. A new confirmed edit can add the member again.

Tracking starts when BB checks the OpenSpec tab in a qualifying workspace. Shell commands and some providers may leave no confirmed file event. Earlier edits, inherited history and gaps during a restart or workspace switch can be missed. Use **All specs** to add missing documents, even when edit history is unavailable.

BB remembers attachments and marks separately for each thread and worktree across restarts. Sending a message, committing or reverting leaves the session intact. If the session is unavailable, browse All specs and use **Retry session**.

Expand **Changes** to see each active change's Proposal, Design, Tasks and Specs, including incomplete changes. **Specifications** lists canonical specs. Both sections preserve nested capability paths. Use Tab and Enter or Space on a group to toggle it. Hover for full names or use **Collapse all** to close every group.

Use **Sort by** to order changes, canonical specs and each change's deltas by date or name in either direction. Newest comes first by default. A change uses its latest known document date. Missing dates sort last and ties use ascending names. Proposal, Design, Tasks and Specs keep their fixed order.

**Search specs** matches part of a change name, capability path or document filename regardless of case. A matching change shows all its documents. Search opens matching branches. Clear the field to restore your previous expansion.

Both views share search and sorting. BB remembers the chosen view, sorting and collapsed groups separately for each thread and worktree across tab changes and restarts. Search text and temporary expansion stay in the panel. If storage is unavailable, you can still navigate. The next sort or group change retries saving.

The catalog includes regular files matching `specs/**/spec.md`, `changes/*/{proposal,design,tasks}.md` and `changes/*/specs/**/spec.md` under `openspec/`. It skips the change archive, symbolic links and unrelated files. Catalog discovery reads metadata only.

The inventory is a snapshot taken when the panel loads. The panel warns if part of the tree is inaccessible or discovery reaches its 20,000-entry budget before finishing. While BB evaluates tab visibility, checks repeat about five seconds after each response, including after initialization, removal or a connection failure. The tab stays hidden if eligibility cannot be confirmed.

## Read documents

Click a document or focus its row and press Enter or Space. BB opens a separate read-only tab. Choose the same document again to focus it, or reopen it after closing. The OpenSpec catalog remains available.

The viewer displays UTF-8 Markdown including lists, task states, tables and code. HTML stays inert. Links and images do not load resources. Select text to see its original line and column range. Columns count UTF-16 code units starting at one. The end points just past the selection. Changing the document clears the selection. No workspace files are modified.

Visible tabs recheck access about every five seconds. A deleted or inaccessible file shows **Document unavailable.** The tab retries while visible. After switching workspaces, open documents from the new catalog.

## Quick start

Use Git, Node.js 24 and npm. Run these commands from the repository root.

```sh
export OPENSPEC_TELEMETRY=0
npm ci --ignore-scripts
npm run spec:check
npm run ci:check
```

OpenSpec 2.4.2 validates spec and change structure. The full check runs TypeScript, BB packaging checks, SDK and unit tests, CI selection tests and a build of the server, host and app bundles. The first build downloads the BB toolchain. No running BB instance is required.

Tasks live in local Beads. Use `bd where` to verify the database and `bd ready --json` to find work. For a fresh clone, follow [local setup](docs/development.md#local-beads).

## Read next

- [Documentation](docs/README.md) and [architecture](docs/architecture.md)
- [Development and CI](docs/development.md)
- [Agent workflow](AGENTS.md) and [capability index](openspec/README.md)
