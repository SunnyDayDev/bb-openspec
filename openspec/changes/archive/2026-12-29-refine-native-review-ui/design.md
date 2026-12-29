# Design

## Context

The pinned BB app resolves only a subset of common icon names. The host can render manifest branding independently of registered artwork. The SDK test harness exposes names without validating their appearance. Existing article, outline, find and review handlers own focus locally.

## Goals / Non-Goals

Keep native keyboard controls, readable feedback and the existing draft icon identifier. Preserve scoped activation, read-only document access, draft semantics and failure messages. Ship English only. Live light and dark acceptance remains part of the series checks.

## Decisions

- Pair a compact SVG mask with the existing registered currentColor artwork. Assert matching geometry and host sizing. Audit other names against BB 0.52.1. Avoid a new icon dependency.
- Use native buttons and selects, BB color pairs, inset focus outlines and wrapping groups. Keep find and review controls outside selectable content. Keep tooltips and accessible names in resources. Do not install global shortcut handlers.
- Use English as the typed resource baseline. Exercise incomplete resources with long synthetic labels without registering a user-facing test locale.

## Risks / Trade-offs

Native menus follow the platform. Very long names may be abbreviated in closed controls, so preserve full labels and titles. BB can change its glyph inventory. Check the real shell after SDK changes. No new I/O or trust boundaries. Existing safe failures and retry actions must remain reachable.
