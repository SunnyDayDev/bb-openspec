# Development

## Local setup

Use Git, Node.js 24 (as in CI) and npm. Run one command at a time from the repository root. The examples use GNU timeout (gtimeout on some systems).

```sh
ulimit -c 0
export OPENSPEC_TELEMETRY=0 GOMAXPROCS=2
npm ci --ignore-scripts
npx --no-install openspec list --specs
npx --no-install openspec list
npm run spec:check
NODE_OPTIONS=--max-old-space-size=1536 timeout -k 5 180 npm run ci:check
```

The lockfile pins OpenSpec 2.4.2. A scoped npm override selects `skills` 1.11.0 to avoid the `tar` advisories reported by npm for the original dependency tree. Recheck the override and skill discovery on upgrades. The [project skills](../.agents/skills/) use the Codex core profile. In BB, inspect discovery with `bb skill list --environment "$BB_ENVIRONMENT_ID"`.

## Plugin checks

The root [manifest](../package.json) pins the stable SDK 0.6.343 and the matching BB CLI 0.52.1 for development. Use the npm scripts to run the pinned CLI. No server, plugin installation or reload is needed.

- `npm run typecheck` checks the TypeScript sources and tests against the SDK declarations.
- `npm test` runs the Node test runner on [plugin tests](../test/) and the CI selector. The SDK fake host exercises server load, install, reload and disposal. The host harness probes temporary directories. The app harness validates frontend registrations and exercises the tab with React and jsdom. No harness exercises a live BB window.
- `npm run build` invokes `bb plugin build`. The first run downloads the build toolchain. Set `BB_DATA_DIR` to an isolated cache directory if needed. Inspect `dist/server.meta.json`, `dist/host.meta.json` and `dist/app.meta.json` for the plugin ID, version and SDK. Generated files stay out of Git.

### Failure and privacy regressions

| Boundary | Evidence |
| --- | --- |
| Activation and monitoring | [Server tests](../test/activation.test.ts) cover failed startup, project, host and worktree changes during registration, worker loss, obsolete hints and cancellation of reads. [Host tests](../test/host.test.ts) suspend native startup until unwatch and exercise cleanup errors. [Panel tests](../test/tab.test.ts) verify manual refresh even without notifications and no polling in unsupported projects. |
| Discovery and reading | [Host tests](../test/host.test.ts) change directory entries at specific metadata checks in temporary workspaces. They verify partial results, file closure, missing and denied reads, invalid UTF-8, recovery and read-only task counts. [Catalog tests](../test/catalog.test.ts) cover absent dates. [Panel tests](../test/tab.test.ts) distinguish a visibly stale snapshot from lost access. |
| Links and content | [Markdown tests](../test/markdown.test.ts) check inert markup, resource attributes, fetch calls, parser fallback and rejected destinations. [Server tests](../test/activation.test.ts) replace a relative destination with a symlink after discovery and check read and attachment refusal, logs and stored metadata. |
| Feedback and isolation | [State keys](../test/state-key.test.ts) separate threads and workspaces. [Panel tests](../test/tab.test.ts) verify the exact RPC inputs for a commented review. [Provider tests](../test/server.test.ts) cover copied markers. [Review tests](../test/review.test.ts) cover failed submission, draft restoration and stale callbacks. |

These are controlled adapter and DOM checks. They do not measure daemon resource use or guarantee an atomic snapshot during concurrent filesystem changes.

### Bounded test runs

Wait for the previous command and its workers to exit before starting another run. The default test runner allows two concurrent files, a 20 second test timeout and a 768 MiB V8 old space limit per process. Compare DOM nodes with boolean assertions such as `assert.ok(actual === expected)`. Formatting two React trees for a failed equality assertion can exhaust memory.

Run a focused check with one worker and an external deadline (use `gtimeout` on systems with GNU coreutils under that name).

```sh
ulimit -c 0
export OPENSPEC_TELEMETRY=0 GOMAXPROCS=2
NODE_OPTIONS=--max-old-space-size=768 timeout -k 3 35 node --max-old-space-size=768 --test --test-concurrency=1 --test-timeout=20000 --test-name-pattern='refresh progress only' test/tab.test.ts
```

Keep the test heap limit scoped to the test command. TypeScript can require more memory when checking the SDK declarations.

See [local performance and resource checks](local-budgets.md) for the opt-in 500-document measurement, observed timings and live verification boundaries.

## GitHub distribution

BB can build this plugin directly from the repository root. Every merge to `main` becomes available to users tracking the [short GitHub URL](../README.md#install), even when the package version stays the same. Keep `main` installable and the package name stable. BB derives the plugin ID `openspec` from it.

For a stable release, match the version in the manifest and lockfile, update the changelog and verify the release commit. With release authorization, publish a new immutable `vX.Y.Z` tag on that commit. Users tracking `@*` can then update. Neither Git install needs an uploaded archive, npm publication or marketplace listing.

In release notes, link to [Install](https://github.com/SunnyDayDev/bb-openspec#install) and [Update](https://github.com/SunnyDayDev/bb-openspec#update). Use the same commands across releases.

```sh
# First install from main
bb plugin install https://github.com/SunnyDayDev/bb-openspec

# Later updates
bb plugin update openspec
```

For acceptance, use an isolated BB instance. Check `bb plugin source openspec` against the intended commit. To test an upgrade, install from a test repository at the previous release, advance its default branch to the candidate, then run `bb plugin outdated` and `bb plugin update openspec`. Verify that the plugin is running, both commits appear in its source history and a second check reports `current`.

## Source package

BB supplies the SDK at runtime. Keep unshimmed runtime imports in dependencies so a Git install can build with development dependencies, optional packages and lifecycle scripts omitted. The development CLI pulls in its own npm tree with audit findings. Check `npm audit` and `npm audit --omit=dev` separately on upgrades and verify the CLI still matches the SDK.

For optional GitHub release assets, create a source archive without running the build. The [script](../scripts/package-source.sh) reads the manifest and files from Git HEAD, ignoring working tree changes. It uses Bash, Git, Node, gzip and shasum. Each new scratch directory contains the versioned tarball and `SHA256SUMS`.

```sh
first=$(scripts/package-source.sh)
second=$(scripts/package-source.sh)
file=$(basename "$first"/*.tar.gz)
(cd "$first" && shasum -a 256 -c SHA256SUMS)
tar -tzf "$first/$file"
cmp "$first/$file" "$second/$file"
cmp "$first/SHA256SUMS" "$second/SHA256SUMS"
```

Check for one versioned directory with the manifest, lockfile, TypeScript configuration, runtime sources, branding, settings guide, README, changelog and architecture. `git archive` uses the commit time and `gzip -n` omits the original name and timestamp. Compare runs at the same commit with the same tools. Keep dependencies, caches, secrets and `dist/` out of the archive. BB rebuilds local sources and generated maps can contain local paths. Use the [local installation instructions](../README.md#local-archive) in an isolated BB instance for acceptance.

## Local Beads

Run `bd where` from the root and check that it resolves to the intended `.beads/` (shared from the primary checkout for linked worktrees). Run `bd ready --json` to see available work. See the [task workflow](../AGENTS.md#work-tracking) for claims, links and closure. The embedded Dolt database is local, ignored by Git and has no remote. A fresh clone will not include tasks.

For a new checkout without a database, check `bd version` and `bd init --help` first. Beads 1.3.4 creates a Git commit during initialization. In an empty temporary directory named `bb-openspec` outside Git, run `bd init --non-interactive --skip-hooks --skip-agents --init-if-missing`. Transfer only the new `.beads/` into the checkout if still absent. The ignore rules are already tracked. If no role is set, run `git config --local beads.role maintainer`. Verify the path and queue again.

## From work to merge

1. Choose work using [agent instructions](../AGENTS.md). Read the [architecture](architecture.md) and [capability index](../openspec/README.md). Check for overlapping changes. Fetch and branch from current `origin/main`.
2. Explore user outcomes. For a product change, run `npx --no-install openspec new change <change-id>` using a kebab-case ID. Use the propose and update skills to complete proposal, design, deltas and tasks. Inspect progress with `npx --no-install openspec status --change <change-id>`.
3. Apply one scenario at a time using red, green, refactor and regression checks. Update the task list and keep the test with its implementation. Use the [PR template](../.github/pull_request_template.md) when authorized to open the PR.
4. Self-review the diff and fix issues. Match each scenario to its implementation and test evidence manually. Use the sync and archive skills, check the index, rerun strict validation and commit `specs: sync and archive <change-id>` separately in that PR.
5. Check the final PR result and residual risks. With explicit merge permission, use GitHub Squash and Merge. Keep releases separate.

## CI rules

The [workflow](../.github/workflows/test.yml) installs locked dependencies and validates OpenSpec on pushes and PRs. [Selection logic](../.github/ci/scope.mjs) compares the push range or the whole PR from its merge base. A nonempty diff entirely under `openspec/` skips code checks. Renames count at both paths.

For a mixed PR, a specs-only update can reuse successful code checks from the preceding head only on a synchronize event. Require preserved ancestry, the same merge base, PR number and exact target SHA, and a successful matching workflow with a successful code or reuse step. Follow the run link in the job summary to inspect the evidence. Missing history, an empty diff, API errors or inconclusive results select full checks.

`npm run ci:check` runs type checking, `bb plugin doctor`, tests (including the public SDK import scan and selector with temporary Git history and simulated GitHub responses) and the bundle build. Keep the workflow run title and check step names aligned with the selector.

## GitHub policy

The public repository protects `main`. Keep the branch up to date and verify **PR checks** on the final head SHA. **Push checks** alone are insufficient. Self-review is sufficient. Use GitHub Squash and Merge with the verified head SHA and explicit authorization. Never push directly to `main`.

## Portable review checks

On BB 0.52.1, a separate macOS Desktop profile and Chromium 141 against a local Linux BB Web instance used synthetic thread drafts. Dispatching rich clipboard events with a book mention between "Before" and "after" retained both neighbors and the short label. Copy exposed HTML with mention metadata and plain text. Two imports with distinct IDs remained separate. Undo removed the second paste. A 65,544-character wire ID survived reload on both clients. This is a tested sample, not the BB maximum. The plugin budgets 65,536 ASCII characters including the provider prefix per portable item. Aggregate draft limits still apply.

Repeat with isolated profiles. Inspect the recovered ID lengths and label, never log the clipboard HTML. Synthetic clipboard events exercise the editor without replacing the macOS clipboard. Use the same tests with real system paste on the isolated Web client when checking native insertion and undo.

In an isolated BB thread, select a passage and add two identical quotes, then drag from inside the mark into adjacent text. Check the three segments by pointer and keyboard. The middle segment lists all three entries. Save one edit, leave another quote blank and type one shared question after the pills. Compare the three previews with the registered review provider in the SDK test host without sending the draft. Repeat rich paste and reload in a second client. Delete just the copy. Check both themes and verify that Add and Save remain inside a 390 by 660 viewport.
