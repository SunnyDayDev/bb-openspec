import assert from 'node:assert/strict'
import test from 'node:test'
import { restoreNavigation } from '../src/navigation.ts'
import { effectiveSettings } from '../src/preferences.ts'

test('first use follows effective settings and remembers either view independent of availability', () => {
  assert.deepEqual(restoreNavigation(undefined), { view: 'current', sort: 'newest', collapsed: [] })
  const settings = effectiveSettings({ defaultView: 'all', defaultSort: 'name' })
  assert.deepEqual(restoreNavigation(undefined, settings), { view: 'all', sort: 'name', collapsed: [] })
  const saved = { view: 'current', sort: 'oldest', collapsed: ['specs/edit'] }
  assert.deepEqual(restoreNavigation(saved, settings), saved)
})

test('bad stored fields recover independently and invalid group IDs stay out', () => {
  assert.deepEqual(restoreNavigation({ view: 'all', sort: 'bad', collapsed: ['change/foo'] }),
    { view: 'all', sort: 'newest', collapsed: ['change/foo'] })
  assert.deepEqual(restoreNavigation({ sort: 'reverseName', collapsed: ['specs/../x'], extra: 1 }),
    { view: 'current', sort: 'reverseName', collapsed: [] })
})
