# Design

## Context

BB renders setting descriptors and persists global values. The plugin already has a descriptor adapter and a per-field resolver, but the server has never registered them. The scoped catalog restores navigation and the tracker processes delayed completion events alongside explicit session actions.

## Goals / Non-Goals

Keep policy decisions on the server. Preserve the existing scoped storage format, verified workspace checks and draft flow. Leave project overrides for a future change at the effective settings boundary.

## Decisions

- Register the adapter once. Read validated values per operation to avoid stale startup state. Feed defaults into navigation recovery so a preference save never rewrites an existing choice.
- Gate review updates before session storage after checking scope. Treat an opted-out update as successful so draft insertion needs no frontend settings check.
- Consume edit identities while disabled, skipping file verification for ignored targets. Use BB change notifications to refresh session hints and bound delayed completions after re-enabling. Simply skipping history while disabled would backfill old edits.
- Distinguish invalid individual fields from a failed settings read. On failure keep saved navigation, surface generic storage and tracking feedback and avoid silently overriding an opt-out. Reuse review retry for an unknown policy.

## Risks / Trade-offs

- Delayed events near a switch → use server completion times and a conservative cutoff at re-enable. Events with indistinguishable timestamps can require manual attachment.
- Recording replay identities costs storage → retain the existing bounded pages and keep text and workspace paths out of settings.
- A previous plugin version ignores preferences → reverting needs no data migration and restores automatic attachments by default.
