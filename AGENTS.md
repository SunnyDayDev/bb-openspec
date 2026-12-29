# Working on bb-openspec

Use Russian with the user by default. Write project files, OpenSpec artifacts, PRs and commits in English.

## Start here

1. Inspect Git status, the repository root, index, active branch and remotes. Preserve unrelated work and local data.
2. Read [architecture](docs/architecture.md), the [capability index](openspec/README.md), affected baseline specs, then active changes (`npx --no-install openspec list`) and their artifacts.
3. Check [development](docs/development.md) and [OpenSpec configuration](openspec/config.yaml). Set `OPENSPEC_TELEMETRY=0`. Run every `openspec` command, including those in skills, as `npx --no-install openspec` from the root.

## Work tracking

Use local Beads for priority, dependencies and status. Keep the requirements in OpenSpec and the implementation checklist in the change's `tasks.md`. Do not copy checklist items into Beads.

1. Check `bd where` for this checkout, then find work with `bd ready --json` and inspect `bd show <id>`.
2. Claim one task with `bd update <id> --claim`. If this is a product change, record its ID or path with `bd update <id> --append-notes "OpenSpec <change-id>"`.
3. Reference the task and change IDs in the PR and add the URL with `bd update <id> --append-notes "PR <url>"`. Keep private details out of the public PR.
4. After delivery, close with `bd close <id> --reason "Delivered in <url>"`. Keep unfinished work open. Never reinitialize an existing database or enable remote sync automatically.

## What belongs in OpenSpec

Cover all customer-visible product logic. Specify scenarios first for each new or changed product rule, plugin interaction, UI, CLI, API, externally observable adapter behavior and error. Group canonical requirements under `openspec/specs/<capability>/spec.md`. Describe expected results and negative or boundary cases.

Keep repository work, CI, helper scripts, tooling, weights, model selection and configuration details in documentation. For mixed changes specify only the consequences for users. An adapter failure displayed to a user needs a scenario. The CI command that tests it belongs in the development guide.

For a coverage gap, verify the existing path and directly related cases from code, tests or a synthetic reproduction. Record observed behavior in a baseline spec first. Put desired differences in a separate change delta. Never present plans as shipped behavior.

## One change at a time

- Start from current `main` on a dedicated branch. Use one OpenSpec change and one GitHub PR per functional change. Keep maintenance outside the product change workflow unless it affects users.
- Explore → Propose → Update as needed. Agree on scenarios before implementation. Plan the whole change in `openspec/changes/<change-id>/` with `proposal.md`, `design.md`, `specs/` and `tasks.md`.
- Apply with TDD. For one scenario, write the smallest test and see it fail for the expected reason. Implement the minimum, refactor, run regressions and tick the task. Include the test and implementation in one passing commit. Never prewrite tests for later tasks.
- Apply DDD, Clean Architecture, SOLID, DRY and KISS pragmatically. Keep domain rules separate from BB and external adapters. Prefer short methods and few dependencies. Justify extra abstraction by a boundary, simpler tests or concrete reuse.
- After PR review (self-review is sufficient) and fixes, reconcile each scenario with code and test results. Verify manually when no verify skill is available. Sync deltas into canonical specs, archive and update the index. Inspect final specs and run strict validation. Use a separate `specs: sync and archive <change-id>` commit in the same PR before merging. For an explicitly agreed series, archive in the last PR.

## Git and CI

Leave changes unstaged and uncommitted unless requested. Never change global settings. Obtain explicit instructions for remote creation, pushes, hosting settings, PR creation, merging and releases individually. A PR request grants no merge or release permission.

Treat `main` as protected. No direct pushes or local merges into it. After final CI and maintainer authorization use GitHub Squash and Merge for one atomic commit per PR. No approving review is required for solo development.

Use `specs:` for OpenSpec, `docs:` for other docs, `feat:` and `fix:` for behavior with tests, `refactor:` for behavior-preserving changes, `test:` for extra coverage, `chore:` for maintenance and `ci:` for CI.

Always run `npm run spec:check`. Run `npm run ci:check` for code or mixed changes. Add real plugin checks there as soon as the application exists. Skip code checks only for a nonempty diff confined to `openspec/` or verified reuse under the [CI rules](docs/development.md). Count both sides of renames. Default to full checks on uncertainty. Review new files, secrets, `git diff --check` and `git status --short --branch` before handoff.
