# Architecture

## Product boundary

bb-openspec will help reviewers read OpenSpec documents in BB, annotate them and pass comments on. The plugin should only activate in projects that use OpenSpec. This is the intended scope. No runtime, UI or plugin manifest exists yet.

| Term | Intended meaning |
| --- | --- |
| Project | The BB project being reviewed. Its files are separate from this plugin's own development specs. |
| Current session | A view that automatically lists specs touched during the active session. |
| All specs | A project-wide view ordered by name or by modification time, newest first. |
| Annotation | Feedback tied to spec content for handoff to the recipient. |
| Capability | A unit of product behavior described in a canonical OpenSpec document. |
| Change | A proposed delta to one or more capabilities, with a design and implementation plan. |

## Design decisions

Use DDD terminology and Clean Architecture dependency direction. Apply SOLID, DRY and KISS pragmatically.

- Keep rules for session membership, ordering and annotation validity independent of BB, filesystem APIs and UI state.
- Let application code coordinate discovery, reading and handoff. Introduce a port when a real boundary needs one.
- BB session events and UI, workspace reads, timestamps, persistence and delivery belong in adapters. Translate external failures into explicit outcomes for the application.
- Treat workspace paths, Markdown, annotations and UI inputs as untrusted. Constrain reads to the selected workspace. Keep secrets out of the UI and logs. Specify delivery boundaries before sending feedback.

Prefer short methods and cohesive classes with few dependencies. Extract an abstraction when it protects a boundary, makes a test simpler without complicating use, or removes demonstrated duplication. Document material trade-offs in the change design. Drive each scenario with a failing test.

## Questions for exploration

- Which project markers count as OpenSpec, and do nested workspaces qualify?
- Which BB signals distinguish a session edit from a pre-existing working tree change? How should renames, deletions and reverted edits appear?
- Do the views include active deltas or archived specs? How are missing dates and ties handled?
- How should an annotation survive a changed document, and who receives it through which BB surface?
- Which SDK version, rendering approach, test runner and build steps fit the first change?

Check the installed BB SDK before committing to APIs. Resolve questions in the relevant [change](../openspec/README.md) before implementation.
