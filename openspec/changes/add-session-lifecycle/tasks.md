# Tasks

## 1. Reconcile membership

- [x] 1.1 Prune missing members and markers on verified refresh. Test deletion, archive, siblings and path reuse with a real host.
- [x] 1.2 Cover empty activation and incomplete or stale results with server tests.
- [x] 1.3 Follow unique moves with private metadata. Test canonical, change and touch renames, copies and ambiguity. Document identity limits.

## 2. Clear and replay

- [x] 2.1 Add scoped clearing. Verify pending events, stale requests, retry, saved state and fresh actions with the SDK harness.
- [x] 2.2 Protect dismissals beyond the recent window. Verify replay across restart and document storage.
- [x] 2.3 Expose localized Clear session. Exercise search, errors, retry and attachment controls in the panel harness.

## 3. Retirement

- [x] 3.1 Retire session storage by thread. Test in-flight writes, restart, other scopes and archive. Document migration and deletion boundaries.

## 4. Integration

- [ ] 4.1 Review the diff, reconcile scenarios with tests and run strict OpenSpec and plugin checks.

## Workflow follow-up

- Sync and archive after review, update the index and verify final checks.
