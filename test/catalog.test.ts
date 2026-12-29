import assert from 'node:assert/strict'
import test from 'node:test'
import { classify, groupCatalog } from '../src/catalog.ts'

test('reject unsafe or unsupported workspace-relative identities', () => {
  for (const path of [
    'openspec/specs/../spec.md', 'openspec/specs/./spec.md', 'openspec/specs//spec.md',
    'openspec/specs/a\\b/spec.md', 'openspec/changes/escape\0/tasks.md', '/openspec/specs/a/spec.md',
    'openspec/changes/archive/specs/a/spec.md', 'openspec/changes/x/nested/design.md',
    'openspec/specs/a/tasks.md', 'openspec/changes/x/notes.md', 'openspec/config.yml',
  ]) assert.equal(classify(path), undefined, path)
})

test('group by change with stable artifact order and latest supported timestamp', () => {
  const { changes } = groupCatalog([
    { path: 'openspec/changes/z/tasks.md', mtimeMs: 1 },
    { path: 'openspec/changes/a/specs/menu/spec.md', mtimeMs: 9 },
    { path: 'openspec/changes/z/specs/menu/spec.md', mtimeMs: 5 },
    { path: 'openspec/changes/z/other.md', mtimeMs: 99 },
    { path: 'openspec/changes/z/proposal.md', mtimeMs: 3 },
    { path: 'openspec/changes/z/design.md', mtimeMs: 2 },
  ])
  assert.deepEqual(changes.map(item => [item.name, item.mtimeMs]), [['a', 9], ['z', 5]])
  assert.deepEqual(changes[0].artifacts, [])
  assert.deepEqual(changes[1].artifacts.map(file => file.kind), ['proposal', 'design', 'tasks'])
  for (const change of changes) {
    assert.deepEqual(change.specs.map(file => file.path), [`openspec/changes/${change.name}/specs/menu/spec.md`])
  }
})

test('canonical and delta names retain the full capability path in each group', () => {
  const names = ['web/menu', 'api/menu']
  const { changes, specifications } = groupCatalog(
    ['openspec', 'openspec/changes/edit'].flatMap(base =>
      names.map(name => ({ path: `${base}/specs/${name}/spec.md`, mtimeMs: 1 }))),
  )
  for (const group of [specifications, changes[0].specs]) {
    assert.deepEqual(group.map(file => file.capability), ['api/menu', 'web/menu'])
  }
  assert.equal(classify('openspec/specs/spec.md')?.capability, 'spec.md')
})
