import assert from 'node:assert/strict'
import test from 'node:test'
import { groupCatalog } from '../src/catalog.ts'
import { Membership, sessionCatalog } from '../src/session.ts'

const canonical = 'openspec/specs/store/cart/spec.md'
const delta = 'openspec/changes/edit/specs/store/cart/spec.md'

function catalog(...paths: string[]) {
  return groupCatalog(paths.map(path => ({ path, mtimeMs: 1 })))
}

test('attach only an exact canonical spec even with identical capability names', () => {
  const members = new Membership()
  members.attach(canonical)
  const all = catalog(canonical, delta, 'openspec/specs/cart/spec.md')
  assert.deepEqual(sessionCatalog(all, members.snapshot()), catalog(canonical))
})
