# Design

## Context

The stable SDK permits keyed action tabs and persisted parameters alongside the fixed catalog. The catalog scope already identifies the thread, environment, host and primary root. A persisted instance can outlive eligibility.

## Goals / Non-Goals

Keep document content transient and independent of navigation storage. Separate source positions from BB APIs. No editor, remote resources, watcher or feedback transport.

## Decisions

- Pass the opaque scope and classified relative path as parameters and key. Use the existing activation check for the launcher, pointing it at the catalog. A visible tab reads independently and ignores stale completions. A shared document cache would complicate invalidation.
- Resolve scope before and after each request. Check directories and file identity around a read-only descriptor read. Reject links, unstable files and decoding errors. Hash the bytes so identical timestamps cannot confuse revisions.
- Use Lezer Markdown with GFM extensions for original offsets. Build only known React elements and inert text from source slices. HTML conversion or matching rendered text by search would lose precise occurrence information.
- Map DOM range endpoints against those slices. Keep the rendered quote and source offsets separately. Use UTF-16 to agree with DOM and JavaScript. Show a compact location only for the current snapshot.

## Risks / Trade-offs

- Full snapshots cost memory and repeated reads. Limit refresh to visible tabs and avoid reparsing unchanged content. Transport and runtime limits still apply.
- Portable Node file checks reduce directory replacement races but cannot provide an atomic directory tree snapshot. Fail closed on observed changes.
- Markdown dialects vary. Preserve unknown syntax and fall back to plain text on parser failure. Refuse ambiguous positions.
- No migration is required. Removing the action registration disables the viewer without affecting stored navigation.
