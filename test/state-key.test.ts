import assert from 'node:assert/strict'
import test from 'node:test'
import { stateKey } from '../src/state-key.ts'

const scope = { threadId: 't', environmentId: 'e', hostId: 'host', root: '/work/🧭' }

test('state keys separate drafts, navigation and membership across threads and worktrees', () => {
  const keys = new Set<string | null>()
  for (const kind of ['draft', 'navigation', 'membership'] as const) {
    for (const context of [
      scope,
      { ...scope, threadId: 't2' },
      { ...scope, environmentId: 'e2' },
      { ...scope, hostId: 'other' },
      { ...scope, root: '/work/other' },
      { ...scope, threadId: 't:a' },
      { ...scope, environmentId: 'a:e' },
    ]) {
      const key = stateKey(kind, context)
      assert.ok(key)
      assert.equal(stateKey(kind, { ...context }), key)
      assert.ok(!keys.has(key))
      keys.add(key)
    }
  }
})

test('incomplete scopes cannot produce a shared key', () => {
  for (const field of Object.keys(scope)) {
    assert.equal(stateKey('draft', { ...scope, [field]: ' ' }), null)
  }
})
