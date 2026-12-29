# Tasks

## 1. Workspace monitoring

- [ ] 1.1 Exercise filtered native batches and disposal in the host harness.
- [ ] 1.2 Verify watched read invalidation, teardown, worker loss and isolation with the server harness.
- [ ] 1.3 Replace eligibility polling and verify initialization, removal and manual refresh in the app harness. Document lifecycle.

## 2. Catalog

- [ ] 2.1 Test confined incremental discovery and progress for changed files and directory replacements.
- [ ] 2.2 Verify scoped cache updates and rescan recovery through watched catalog RPCs.
- [ ] 2.3 Remove catalog polling, document reconciliation and verify idle and manual refresh behavior in the panel.

## 3. Viewer

- [ ] 3.1 Test host outcomes for missing, unsafe and temporarily unreadable files.
- [ ] 3.2 Verify targeted invalidation and cancellation on supersession and unwatch.
- [ ] 3.3 Replace document polling and verify reading position, stale feedback, deletion and retry. Document viewer limits.

## 4. Integration

- [ ] 4.1 Review scenario evidence and run strict validation and full plugin checks.
