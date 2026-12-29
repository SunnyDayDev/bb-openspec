# Proposal

## Why

BB 0.52.1 shows a lightning bolt for OpenSpec and refresh. Reviewers also encounter plain text actions competing for space with an unstyled outline and little separation between review actions and document text.

## What Changes

Use the existing checked book across OpenSpec surfaces, choose supported action icons, group theme-aware controls and keep keyboard focus and names visible in narrow panels. Protect English fallback for incomplete translations.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `openspec-activation` — recognizable tab and English resource fallback.
- `spec-catalog` — identifiable documents, view state and compact actions.
- `document-viewer` — keyboard-friendly responsive navigation and find.
- `review-annotations` — recognizable review actions and accessible editing.

## Impact

Affects BB branding, frontend controls and message resources. No new locale, dependency, API, document mutation, storage or draft format change.
