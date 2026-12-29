# Design

## Context

BB serializes mentions as @label with UTF-16 ranges. Resolution gets only the identifier. Existing v1 and v2 markers use the same JSON line format and distinguish uniqueness evidence for relocation.

## Goals / Non-Goals

Preserve exact passage and draft boundaries and the verified viewer's existing conflict checks. Keep submission, restoration and persistence in BB. No new UI surface or hidden context channel.

## Decisions

- Keep the single-line deletion contract. Use a short path and range, stable English field names and individually quoted strings with reversible escapes for control characters, quotes and backslashes. Raw multiline text could consume a neighboring entry or unrelated text.
- Version the marker to carry validated numeric offsets for original, current and folded selections alongside the existing identity data. Keep paths and content exclusively in visible text. A server lookup cannot verify destination scope.
- Validate the complete line against its canonical representation and the marker before projecting it. Match edits by annotation identity, verify the expected marker and body, then replace text and mention metadata atomically. Reject duplicate identities and overlapping ranges.

## Risks / Trade-offs

- Manual edits or failed replacements can break recognition. Leave unrecognized text intact and keep the existing conflict warning on failed updates.
- Escapes cost space and many folded gaps lengthen identifiers. BB limits still apply. Keep insertion failure recoverable and verify the host separately in the series integration check.
- Future language changes must continue to recognize the original protocol labels.

## Migration Plan

Read both earlier versions without eagerly rewriting the draft. Emit the new format on insertion or update. After rollback, remove unsupported markers before sending the still-visible text or reopen with the newer plugin.
