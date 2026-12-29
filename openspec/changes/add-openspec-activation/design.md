# Design

## Context

The stable BB SDK 0.6.343 gives fixed thread tabs a synchronous visibility hook, a thread ID and a nullable environment reference. Its live queries retain successful data on error and do not poll at expiry. See the proposal for the reviewer's goal.

## Goals / Non-Goals

Separate recognition, workspace authority and rendering. Bound filesystem work independently of repository size. Do not enumerate documents, persist status or introduce workspace mutations.

## Decisions

- Accept only thread and environment IDs under a strict schema. Resolve the thread and ready environment on the server before probing, and verify scope again before returning the result. A project default path or a local server fallback can select the wrong worktree.
- Use the plugin's host entry on the explicit host. A shallow metadata probe can reject symbolic links and stop after the first child of each marker directory. The generic recursive path listing would scan unrelated files and can truncate results. Treat uncertain access as unavailable and keep details off the wire.
- Use a shared BB query keyed by both IDs. A mounted visibility hook schedules refreshes even while hidden. A short polling interval trades some latency for simple cleanup and recovery without persistent per-workspace watchers. Ignore retained values on query errors. Render status through English resources and native tab layout.

## Risks / Trade-offs

- Filesystem races → reject links and check directory identity across inspection. This is a metadata snapshot, never authority for a later document read.
- Experimental SDK surface → pin compatible versions and exercise server, host and app registrations in tests.
- A nonempty directory can contain unrelated entries → report detection only. No classification or counts.

## Migration Plan

Ship the three entry points together. Reverting the package requires no stored data migration.
