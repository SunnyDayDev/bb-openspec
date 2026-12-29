# Tasks

## 1. Host recognition

- [x] 1.1 Detect each direct marker independently in host fixture tests, including malformed YAML.
- [x] 1.2 Reject unrelated entries and links in filesystem tests and document the probe boundary.

## 2. Workspace authority

- [x] 2.1 Route the query to the primary worktree and explicit host in the BB harness.
- [x] 2.2 Verify invalid input, unready environments and in-flight workspace changes cannot activate the tab.
- [x] 2.3 Verify failures produce a safe unavailable result and document resolution.

## 3. Native tab

- [ ] 3.1 Test conditional registration and visibility in the app harness.
- [ ] 3.2 Render and test accessible English loading, unavailable, empty and detected statuses.
- [ ] 3.3 Test live initialization, removal, recovery and timer cleanup.
- [ ] 3.4 Test isolation on context changes and document the entry and limits.

## 4. Integration

- [ ] 4.1 Review the diff, reconcile scenarios and pass strict validation, full CI and secret checks.

## Workflow follow-up

- Sync, archive and update the index in the same PR.
