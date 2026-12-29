# Design

## Context

The viewer maps a DOM range to the rendered quote and original UTF-16 endpoints. BB already verifies the document tuple on entry and refresh. The reader unmounts while hidden.

## Goals / Non-Goals

Preserve source identity through focus changes and comment edits. Keep the composer boundary explicit. Do not register a provider, infer a recipient, enqueue writes or change workspace files.

## Decisions

- Combine the verified document tuple with the mapped selection and a fresh UUID on preparation. Text hashes would conflate repeated quotes. Keep comment edits separate from the original until confirmed.
- Extend the existing location strip with native buttons and an open-book glyph. Use BB's plain text clipboard helper. Keep browser copy shortcuts intact. Report denial and rejection via English resources.
- Use one compact editor. Add to Chat opens preparation. Without an insertion adapter the only confirmation keeps a local annotation and explains the limitation. An optional callback accepts one complete annotation and reports success or failure. A failed operation keeps the editor open. No bulk action or submission.
- Keep local annotations and input in open-tab memory under the same opaque scope and path as reading state. A compact indicator navigates individual passages. Hide feedback until verification, restrict highlights to the original revision and clear on explicit close. Render user text through React.
- Keep separate visible ranges across folded content. Project original ranges onto normalized text runs and split at boundaries alongside find results. A DOM overlay would lose alignment across wrapping and folds. Preserve the source offsets for subsequent selections.

## Risks / Trade-offs

- BB reload or explicit close discards local work → label the temporary lifetime in the editor. A missed close hook may retain memory until reload.
- Document changes can invalidate coordinates → keep old notes locally identifiable and prevent highlighting or inserting against another revision.
- Host failure → report generic copy or insertion errors. Keep the proposed input for retry. The eventual adapter must independently verify the live composer and scope.
