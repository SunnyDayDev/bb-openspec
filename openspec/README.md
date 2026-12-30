# Capability index

This index covers the plugin's customer-visible behavior. The [architecture](../docs/architecture.md) describes the implementation and its boundaries.

| Capability | Canonical spec | Behavioral checks |
| --- | --- | --- |
| OpenSpec activation | [Root markers, native monitoring, cancellation and recovery, worktree scope, tab identity and English fallback](specs/openspec-activation/spec.md) | [Host](../test/host.test.ts), [server](../test/activation.test.ts), [tab](../test/tab.test.ts), [resources](../test/messages.test.ts) |
| Spec catalog | [Responsive catalog controls, global defaults, Current session, optional agent edit and review attachment, attachment reconciliation, session recovery, clearing and retirement, All specs, discovery, incremental refresh, task progress, search, ordering and remembered navigation](specs/spec-catalog/spec.md) | [Host](../test/host.test.ts), [settings](../test/server.test.ts), [preferences](../test/preferences.test.ts), [scope and tracking](../test/activation.test.ts), [catalog](../test/catalog.test.ts), [membership](../test/session.test.ts), [navigation](../test/navigation.test.ts), [panel](../test/tab.test.ts) |
| Document viewer | [Side-panel file routing, workspace verification, source line targets, native tab reuse, compact keyboard navigation, live updates and recovery, outline, find, internal links, reading position, semantic Markdown, task progress and source coordinates](specs/document-viewer/spec.md) | [Access](../test/host.test.ts), [scope](../test/activation.test.ts), [tabs](../test/tab.test.ts), [Markdown, navigation and selection](../test/markdown.test.ts) |
| Review annotations | [Selection controls, optional comments, overlapping highlights, portable review pills, independent copies, legacy draft compatibility, relocation, outdated context and submission recovery](specs/review-annotations/spec.md) | [Pill interactions and rich paste](../test/pill.test.ts), [Draft format and marker validation](../test/draft-review.test.ts), [Annotation, editor and submission](../test/review.test.ts), [File identity](../test/host.test.ts), [marker privacy](../test/server.test.ts), [BB draft, clipboard and tab isolation](../test/tab.test.ts), [source mapping](../test/markdown.test.ts) |

## Coverage

Cover all product logic delivered to users. Specify new or changed scenarios before implementation, including plugin behavior, UI, CLI, API, observable adapter outcomes and errors. Group requirements in `openspec/specs/<capability>/spec.md`. Add a row linking to the spec and real checks when a capability lands.

Keep development workflows, CI, maintenance, helper scripts, tooling, weights, model choices and configuration details in [documentation](../docs/README.md). For mixed changes specify only the effects a user can observe.

## Gaps and changes

For uncovered behavior encountered later, inspect code and tests or reproduce with synthetic data. Capture the current path and directly related cases in the baseline first. Describe the requested change separately in its delta.

From the repository root, run `npx --no-install openspec list` to find [active changes](changes/), and `npx --no-install openspec list --specs` for [canonical specs](specs/). Completed changes live in the [archive](changes/archive/).

Run `npm run spec:check` for strict structural validation. It cannot establish behavioral coverage. Follow the [development guide](../docs/development.md) to verify, sync and archive.
