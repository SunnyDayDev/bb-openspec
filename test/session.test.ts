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

const design = 'openspec/changes/edit/design.md'

test('attach an incomplete change and project new siblings from each inventory', () => {
  const members = new Membership()
  members.attach(delta)
  const session = members.snapshot()
  assert.deepEqual(sessionCatalog(catalog(delta, canonical), session), catalog(delta))
  const siblings = [design, delta, 'openspec/changes/edit/tasks.md', 'openspec/changes/edit/proposal.md']
  const all = catalog(...siblings, canonical, 'openspec/changes/editor/design.md')
  assert.deepEqual(sessionCatalog(all, session), catalog(...siblings))
})

test('merge manual and confirmed sources without promoting siblings to touched', () => {
  const members = new Membership()
  members.attach(design)
  assert.deepEqual(members.snapshot().touched, [])
  members.touch(delta)
  members.touch(delta)
  members.attach(design)
  members.touch(canonical)
  members.attach(canonical)
  members.touch('openspec/changes/archive/design.md')
  assert.deepEqual(members.snapshot(), {
    members: ['openspec/changes/edit', canonical], touched: [delta, canonical],
  })
})

test('detach a whole group and reattach on new work without reviving old markers', () => {
  const members = new Membership()
  members.touch(canonical)
  members.touch(delta)
  members.detach(design)
  assert.deepEqual(members.snapshot(), { members: [canonical], touched: [canonical] })
  members.touch(design)
  members.detach(canonical)
  assert.deepEqual(members.snapshot(), { members: ['openspec/changes/edit'], touched: [design] })
})

test('matching identities cannot move a canonical member into an active change', () => {
  const members = new Membership()
  members.touch(canonical)
  members.remember([{ path: canonical, fileId: 'original' }])
  members.reconcile([{ path: delta, fileId: 'original' }])
  assert.deepEqual(members.snapshot(), { members: [], touched: [] })
})

test('ambiguous matches at new paths require fresh attachment', () => {
  const members = new Membership()
  members.touch(canonical)
  members.remember([{ path: canonical, fileId: 'original' }])
  members.reconcile(['one', 'two'].map(name => ({ path: 'openspec/specs/' + name + '/spec.md', fileId: 'original' })))
  assert.deepEqual(members.snapshot(), { members: [], touched: [] })
})
