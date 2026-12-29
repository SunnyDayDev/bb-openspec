# Design

## Context

The stable SDK app shares a lightweight activation query between visibility and the fixed panel. The existing host entry already works on remote worktrees.

## Goals / Non-Goals

Keep discovery independent of rendering and reusable across callers. Do not fetch Markdown, persist state or introduce a background scan.

## Decisions

- Scope a second query to the mounted panel. Share the server's before/after workspace verification with activation. Never accept a root from the UI. Recheck cached results on context entry.
- Walk only eligible branches on the host. A workspace-wide file list could truncate before reaching OpenSpec and would still need timestamps. Bound enumeration, skip links, check directory identities and report incomplete results. Discard untrusted results on context loss.
- Use slash-separated workspace-relative paths for identity within a resolved workspace. A pure classifier provides kind, change and full capability name. Accept zero directory components in ** and display spec.md in that case. Future watcher events must pass the same classifier and filesystem verification. A viewer must re-resolve scope and validate the path and file again at read time. A catalog entry grants no read authority.
- Group metadata deterministically in the client. Use native disclosure buttons and lists with BB icons and theme tokens. Keep collapse state local to the mounted context.

## Risks / Trade-offs

- Concurrent replacements → check identities around traversal and reject changed directories. Metadata snapshots cannot guarantee atomicity across edits.
- Large or inaccessible trees → warn on incomplete enumeration and keep known siblings. A fresh panel mount obtains another snapshot.
- Transport failures → return a generic unavailable state and suppress cached rows.
