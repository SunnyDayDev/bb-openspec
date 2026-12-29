import assert from 'node:assert/strict'
import test from 'node:test'
import { classify } from '../src/catalog.ts'

test('reject unsafe or unsupported workspace-relative identities', () => {
  for (const path of [
    'openspec/specs/../spec.md', 'openspec/specs/./spec.md', 'openspec/specs//spec.md',
    'openspec/specs/a\\b/spec.md', 'openspec/changes/escape\0/tasks.md', '/openspec/specs/a/spec.md',
    'openspec/changes/archive/specs/a/spec.md', 'openspec/changes/x/nested/design.md',
    'openspec/specs/a/tasks.md', 'openspec/changes/x/notes.md', 'openspec/config.yml',
  ]) assert.equal(classify(path), undefined, path)
})
