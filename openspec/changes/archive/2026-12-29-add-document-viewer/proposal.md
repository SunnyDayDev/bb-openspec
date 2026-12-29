# Proposal

## Why

BB reviewers can browse a catalog but cannot read the documents there. Opening a document should preserve the catalog and let a reviewer identify exactly which passage they selected.

## What Changes

- Open or focus a native thread tab from any supported document row.
- Read a verified snapshot and display selectable, inert Markdown.
- Resolve selections to the original revision, section and source range.
- Exclude editing, following links, tracking progress, annotation actions and persistent reading positions.

## Capabilities

### New Capabilities

- `document-viewer` covers native document tabs, verified reads, rendering and source selection.

### Modified Capabilities

- `spec-catalog` makes document rows keyboard-accessible open actions.

## Impact

A new scoped read crosses the BB app, server and host. The app adds an action tab and a Markdown parser with source positions. No workspace writes or storage migration are required.
