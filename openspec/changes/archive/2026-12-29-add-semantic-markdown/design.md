# Design

## Context

The viewer renders Lezer nodes as inert React elements. Each selectable text node has one parent with a normalized source offset. Selection recovery checks those offsets against the snapshot.

## Goals / Non-Goals

Preserve this contract and the native heading hierarchy. Keep interpretation local to the parsed snapshot. Do not rewrite Markdown, parse HTML, intercept copy or add a new tab or service.

## Decisions

- Classify document headings by rank and trimmed OpenSpec syntax. Track open groups in source order and close them on peer or higher headings. Reading the parsed block structure avoids mistaking quoted or fenced examples for sections.
- Label compact groups from their actual headings. Keep the four operation names visible with themed leading rules, so meaning survives palette overrides. Avoid extra badges that would pollute copied text.
- Decorate text runs between Markdown tokens. Split at Unicode-aware word boundaries and assign each fragment its own original start. Leave code and literal fallback paths untouched. This avoids DOM mutation and matching repeated words by search during selection.

## Risks / Trade-offs

- Nonstandard heading syntax or a keyword split by formatting inside the word can evade recognition. Keep those passages readable with ordinary Markdown rendering.
- Dense prose creates more spans. Only split matched runs and reuse rendering for unchanged snapshots.
- Document text is untrusted. Use fixed elements and styles, with generated identifiers independent of titles. Keep the existing plain text fallback on parser failure and generic errors on read failure. No new adapter calls or migration are needed.
