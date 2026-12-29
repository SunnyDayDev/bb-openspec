# Design

## Context

The panel groups a verified metadata snapshot by name and keeps disclosure in React. All specs is the only implemented view. Global defaults already include Current session and newest first. See proposal.md for scope.

## Goals / Non-Goals

Share ordering and filtering across arbitrary view inventories. Keep RPC validation, BB storage and UI separate from catalog rules. Avoid simulated session data, document reads, workspace writes and new settings controls.

## Decisions

- Group and order once per inventory and sort choice. Filter that result by normalized literal substrings so hiding a newer child cannot change the parent's date. Preserve role order. Use full capability paths and Markdown filenames to disambiguate documents.
- Store collapsed IDs independently of transient search disclosure. Reset the latter on query changes. Offer labeled native controls with resource text. Keep the preferred view even when rendering the available fallback.
- Load navigation with the verified catalog to avoid independent snapshots. Bind writes to a server-derived digest of the navigation key and recheck the BB scope. Never accept a root from the app. Use BB plugin KV for compact JSON instead of browser state or project files. Validate records field by field and writes strictly. Serialize updates to avoid out-of-order saves.

## Risks / Trade-offs

- Large trees can exceed the KV row limit. Report storage failures in the panel and keep local interaction available.
- Old or malformed preferences can arrive independently. Resolve missing values through the existing defaults. Keep search text out of storage and requests.
- A disconnected panel can lose unsaved changes. Show a generic warning and allow another save on the next change.

## Migration Plan

Deploy app and server together. Missing navigation rows use defaults. Rolling back leaves unused plugin data and requires no project migration.
