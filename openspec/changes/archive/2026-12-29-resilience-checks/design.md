# Design

## Context

The existing leave scenario requires monitoring to stop. In the SDK host harness, unwatch during a suspended registration found no subscription. Once resumed, the host emitted a signal and kept the subscription until teardown. On the server, a matching host and identifier alone allow signals before the final workspace check.

## Goals / Non-Goals

Tie callbacks to a single live registration and recheck on startup. Preserve manual recovery, existing scopes, the SDK contract and read-only access. No polling, persistent tokens or additional watchers.

## Decisions

- Reserve a registration in the host map before asynchronous work. Unwatch removes it immediately. Only the same registration can adopt a subscription or emit events. Waiting for cancellation of a remote call alone leaves a race with registration.
- Keep the server's pending ID for cancellation and worker recovery. Enable signals only after successful registration and scope comparison. The existing startup invalidation covers intervening changes without buffering unverified paths.
- Exercise existing I/O boundaries with temporary workspaces and scoped filesystem mocks. Use controlled promises for registration ordering to avoid timing assumptions.

## Risks / Trade-offs

- A readiness check can miss early hints. The initial recheck covers them and manual refresh stays available during outages.
- The host relies on native disposal and call delivery. Detach callbacks before disposal so a failed cleanup cannot publish stale events. Worker termination remains BB's responsibility.
- Portable filesystem checks cannot provide atomic snapshots. Test observed replacements and missing entries without claiming protection from every race.
