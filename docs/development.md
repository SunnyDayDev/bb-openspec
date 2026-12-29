# Development

## Local setup

Use Git, Node.js 22.20.0 or newer (CI uses 24) and npm. From the repository root run

```sh
export OPENSPEC_TELEMETRY=0
npm ci --ignore-scripts
npx --no-install openspec list --specs
npx --no-install openspec list
npm run spec:check
npm run ci:check
```

The lockfile pins OpenSpec 2.4.2. A scoped npm override selects `skills` 1.11.0 to avoid the `tar` advisories reported by npm for the original dependency tree. Recheck the override and skill discovery on upgrades. The [project skills](../.agents/skills/) use the Codex core profile. In BB, inspect discovery with `bb skill list --environment "$BB_ENVIRONMENT_ID"`. No application build or test suite exists. When implementation starts, verify the installed BB SDK and wire the actual build, tests and any required install steps into CI.

## Local Beads

Run `bd where` from the root and check that it resolves to this checkout's `.beads/`. Run `bd ready --json` to see available work. See the [task workflow](../AGENTS.md#work-tracking) for claims, links and closure. The embedded Dolt database is local, ignored by Git and has no remote. A fresh clone will not include tasks.

For a new checkout without a database, check `bd version` and `bd init --help` first. Beads 1.3.4 creates a Git commit during initialization. In an empty temporary directory named `bb-openspec` outside Git, run `bd init --non-interactive --skip-hooks --skip-agents --init-if-missing`. Transfer only the new `.beads/` into the checkout if still absent. The ignore rules are already tracked. If no role is set, run `git config --local beads.role maintainer`. Verify the path and queue again.

## From work to merge

1. Choose work using [agent instructions](../AGENTS.md). Read the [architecture](architecture.md) and [capability index](../openspec/README.md). Check for overlapping changes. Once a remote exists, fetch and branch from current `origin/main`.
2. Explore user outcomes. For a product change, run `npx --no-install openspec new change <change-id>` using a kebab-case ID. Use the propose and update skills to complete proposal, design, deltas and tasks. Inspect progress with `npx --no-install openspec status --change <change-id>`.
3. Apply one scenario at a time using red, green, refactor and regression checks. Update the task list and keep the test with its implementation. Use the [PR template](../.github/pull_request_template.md) when authorized to open the PR.
4. Self-review the diff and fix issues. Match each scenario to its implementation and test evidence manually. Use the sync and archive skills, check the index, rerun strict validation and commit `specs: sync and archive <change-id>` separately in that PR.
5. Check the final PR result and residual risks. With explicit merge permission, use GitHub Squash and Merge. Keep releases separate.

## CI rules

The [workflow](../.github/workflows/test.yml) installs locked dependencies and validates OpenSpec on pushes and PRs. [Selection logic](../.github/ci/scope.mjs) compares the push range or the whole PR from its merge base. A nonempty diff entirely under `openspec/` skips code checks. Renames count at both paths.

For a mixed PR, a specs-only update can reuse successful code checks from the preceding head only on a synchronize event. Require preserved ancestry, the same merge base, PR number and exact target SHA, and a successful matching workflow with a successful code or reuse step. Follow the run link in the job summary to inspect the evidence. Missing history, an empty diff, API errors or inconclusive results select full checks.

`npm run ci:check` currently tests the selector with temporary Git history and simulated GitHub responses. Add plugin checks to this command with the first code. Keep the workflow run title and check step names aligned with the selector.

## GitHub policy

Target a public `bb-openspec` repository. Protect `main` with PRs, up-to-date branches and the required **PR checks** job. Require zero approving reviews. Disable direct pushes, force pushes and deletion. Allow squash merges only. The distinct **Push checks** job cannot substitute for the PR result. Verify these settings on GitHub after publication.
