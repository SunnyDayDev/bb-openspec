# Proposal

## Why

BB reviewers need a reliable entry to OpenSpec in the checkout they are reviewing. A tab shown for every project or based on another worktree would mislead them.

## What Changes

- Recognize direct OpenSpec markers in the current thread's primary workspace without running the CLI or parsing configuration.
- Offer a native thread tab with an accessible status, refresh it after initialization or removal and isolate workspace transitions.
- Exclude catalog discovery, document reads, edits, commands and settings.

## Capabilities

### New Capabilities

- `openspec-activation` covers workspace eligibility, tab visibility and status.

### Modified Capabilities

None.

## Impact

Add a read-only host probe, a validated BB server query and a fixed app tab. Update English resources, tests and documentation.
