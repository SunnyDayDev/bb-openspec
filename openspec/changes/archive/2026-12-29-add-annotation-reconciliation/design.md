# Design

## Context

The viewer already maps rendered selections back to Markdown, stores local notes in tab memory and parses complete native draft lines. A revision mismatch currently disables confirmation. The SDK reports successful local submission including queue acceptance without identifying individual messages.

## Goals / Non-Goals

Preserve user input, restrict updates to complete scoped reviews and keep the original range immutable. BB continues to own submission and queue editing. No workspace writes, background document reads or independent delivery log.

## Decisions

- Map exact rendered quotes through ordered source runs. Require uniqueness before and after a revision change. Avoid nearest-line guesses. Keep folded gaps conservative and never serialize hidden Markdown. Store origin evidence with the marker and visible status or current range alongside the original JSON.
- Match a renamed file only by a scoped digest of stable single-link filesystem metadata from a verified read. Reconcile when the destination opens. This avoids scanning or opening unrelated files in response to a missing path.
- Reconcile complete draft lines through guarded replacement, preserving surrounding text and attachments. A verified missing result can still present the editor. Recheck the scope and current read before appending original context.
- Observe submission and retain an in-flight snapshot in tab memory across navigation. A success signal retires only that attempt. On uncertain outcome offer explicit recovery, avoiding automatic reinsertion and duplicate delivery.

## Risks / Trade-offs

- Multiple occurrences, folded gaps and absent identity evidence → prefer outdated context over a false match.
- Limited composer signals and unmounted views → reconcile on verified return and ask the reviewer to check before restoring unconfirmed work. Never modify a queue.
- Draft conflicts and malformed markers → refuse unsafe writes, expose safe feedback and keep original text.

## Migration Plan

Read existing draft lines conservatively. New metadata stays in the draft or app memory. Downgrading may leave newer lines as visible text without interactive controls.
