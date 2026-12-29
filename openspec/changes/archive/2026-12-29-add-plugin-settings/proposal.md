# Proposal

## Why

Reviewers currently have to change the initial catalog order for each new workspace and cannot opt out of automatic attachments. BB can remember these preferences across projects.

## What Changes

- Expose the two initial catalog choices and independent agent edit and review switches in BB settings.
- Respect saved navigation, current membership and manual actions when defaults change.
- Keep project overrides, project configuration writes and changes to draft insertion outside this change.

## Capabilities

### New Capabilities

### Modified Capabilities

- `spec-catalog` gains global defaults and optional automatic attachment for future actions.

## Impact

Connect the existing preferences adapter to the server, session tracker and catalog. Use native BB controls and existing storage without new dependencies.
