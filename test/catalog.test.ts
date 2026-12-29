import assert from 'node:assert/strict'
import test from 'node:test'
import { classify, filterCatalog, groupCatalog } from '../src/catalog.ts'
import { CatalogCache } from '../src/catalog-cache.ts'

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

test('order changes, canonical specs and deltas in both directions', () => {
  const documents = ['c', 'a', 'b'].flatMap((name, mtimeMs) => [
    { path: `openspec/changes/${name}/design.md`, mtimeMs },
    { path: `openspec/specs/${name}/spec.md`, mtimeMs },
    { path: `openspec/changes/x/specs/${name}/spec.md`, mtimeMs },
  ])
  for (const [sort, expected] of [
    [undefined, 'bac'], ['oldest', 'cab'], ['name', 'abc'], ['reverseName', 'cba'],
  ] as const) {
    const { changes, specifications } = groupCatalog(documents, sort)
    assert.equal(changes.map(group => group.name).join('').replace('x', ''), expected)
    for (const specs of [specifications, changes.find(group => group.name === 'x')!.specs]) {
      assert.equal(specs.map(file => file.capability).join(''), expected)
    }
  }
})

test('undated entries come last and ties use ascending names in either date order', () => {
  const documents = [
    { path: 'openspec/changes/z/tasks.md', mtimeMs: null },
    { path: 'openspec/changes/z/design.md', mtimeMs: -1 },
    { path: 'openspec/changes/c/design.md', mtimeMs: -1 },
    { path: 'openspec/changes/b/tasks.md', mtimeMs: null },
    { path: 'openspec/changes/a/tasks.md', mtimeMs: null },
    { path: 'openspec/specs/a/spec.md', mtimeMs: null },
    { path: 'openspec/specs/z/spec.md', mtimeMs: 0 },
  ]
  for (const sort of ['newest', 'oldest'] as const) {
    const { changes, specifications } = groupCatalog(documents, sort)
    assert.deepEqual(changes.map(group => group.name), ['c', 'z', 'a', 'b'])
    assert.equal(changes[1].mtimeMs, -1)
    assert.deepEqual(specifications.map(file => file.capability), ['z', 'a'])
  }
})

test('search a view by Unicode names without changing group dates or including unrelated rows', () => {
  const view = groupCatalog([
    { path: 'openspec/changes/КОРЗИНА/design.md', mtimeMs: 8 },
    { path: 'openspec/changes/КОРЗИНА/specs/ui/Café/spec.md', mtimeMs: 2 },
    { path: 'openspec/changes/other/tasks.md', mtimeMs: 6 },
    { path: 'openspec/specs/UI/Cafe\u0301/spec.md', mtimeMs: 4 },
  ])
  const find = (term: string) => filterCatalog(view, term)
  assert.deepEqual(find(' корз ').changes, [view.changes[0]])
  const matches = find('ui/CAFÉ')
  assert.deepEqual(matches.specifications, view.specifications)
  assert.deepEqual(matches.changes, [{ ...view.changes[0], artifacts: [] }])
  assert.deepEqual(find('DESIGN.md').changes, [{ ...view.changes[0], specs: [] }])
  assert.deepEqual(find('spec.md').changes, matches.changes)
  assert.deepEqual(find('openspec/'), { changes: [], specifications: [] })
  assert.equal(find('  '), view)
})

test('coalesce hints up to the catalog cache limit and discard overflow', async () => {
  const cache = new CatalogCache()
  const hints = Array.from({ length: 1024 }, (_, i) => `openspec/specs/item-${i}/spec.md`)
  const scans: (number | undefined)[] = []
  const scan = async (paths?: string[]) => {
    scans.push(paths?.length)
    return { partial: false, documents: [] }
  }
  await cache.read('first', scan)
  cache.invalidate([hints[0], hints[0]])
  await cache.read('first', scan)
  cache.invalidate(hints)
  await cache.read('first', scan)
  cache.invalidate(hints)
  cache.invalidate(['openspec/specs/extra/spec.md'])
  await cache.read('first', scan)
  cache.invalidate([hints[0]])
  await cache.read('second', scan)
  assert.deepEqual(scans, [undefined, 1, 1024, undefined, undefined])
})
