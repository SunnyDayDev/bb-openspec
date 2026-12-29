# Proposal

## Why

Reviewers currently have to attach every specification or change by hand and lose that context on restart. A new confirmed agent edit should bring the right documents into Current session without attributing existing workspace changes to the reviewer’s thread.

## What Changes

- Track completed agent file additions and updates within a verified thread workspace, including on already modified files.
- Keep attachments, exact touches and detach decisions across restarts. Explain partial coverage and retain manual controls.
- Exclude speculative history import, shell inference, workspace edits, filesystem reconciliation, session clearing and settings UI.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `spec-catalog` gains confirmed edit attribution, durable membership and coverage feedback.

## Impact

The BB server uses thread event history, lifecycle and change notifications, confined catalog checks and private plugin storage. The existing session query supplies safe feedback to the panel. No new runtime dependency or document write is needed.
