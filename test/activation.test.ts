import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { createFakePluginHost, makeThreadResponse } from '@get-bb/plugin-sdk/testing'
import plugin from '../src/server.ts'

const scope = { threadId: 'thread', environmentId: 'worktree' }

function setup(t: TestContext, onProbe = () => {}) {
  const thread = makeThreadResponse({ id: scope.threadId, environmentId: scope.environmentId })
  const environment = {
    id: scope.environmentId, projectId: thread.projectId, path: '/linked', hostId: 'remote',
    status: 'ready', isWorktree: true, isGitRepo: true, hostLifecycle: 'active',
    lifecycle: { phase: 'active', retireAt: null, teardown: null },
    additionalPaths: [{ path: '/main', replaces: null }],
    baseBranch: null, branchName: null, createdAt: 0, defaultBranch: null,
    environmentProviderId: null, environmentProviderInstanceKey: null,
    environmentProviderSelection: null, heldBy: null, managed: true,
    mergeBaseBranch: null, name: null, statusMessage: null, updatedAt: 0,
    workspaceProvisionType: 'managed-worktree',
  } as const
  const calls: unknown[] = []
  const { bb, harness } = createFakePluginHost({
    pluginId: 'openspec',
    sdk: {
      threads: { get: async () => thread },
      environments: { get: async () => ({ ...environment, additionalPaths: [...environment.additionalPaths] }) },
    },
    experimental_callHostRpc({ hostId, method, input }) {
      calls.push({ hostId, method, input })
      onProbe()
      return method === 'catalog' ? { documents: [], partial: false } : 'empty'
    },
  })
  t.after(() => harness.lifecycle.dispose())
  plugin(bb)
  return { thread, environment, calls,
    catalog: (input: unknown = scope) => harness.behavior.callRpc('catalog', input),
    query: (input: unknown = scope) => harness.behavior.callRpc('activation', input) }
}

test('probe the explicit host and primary worktree, excluding additional paths', async t => {
  const { calls, query } = setup(t)
  assert.equal(await query(), 'empty')
  assert.deepEqual(calls, [{ method: 'probe', hostId: 'remote', input: { root: '/linked' } }])
})

test('reject forged inputs and stale, incomplete or unready contexts', async t => {
  const { query, calls, environment } = setup(t)
  for (const input of [{ ...scope, root: '/main' }, { ...scope, hostId: 'other' }, null]) {
    await assert.rejects(query(input), { code: 'invalid_input' })
  }
  assert.equal(await query({ ...scope, environmentId: 'other' }), 'unavailable')
  assert.equal(await query({ ...scope, threadId: 'other' }), 'unavailable')
  for (const invalid of [
    { status: 'creating' }, { hostLifecycle: 'removed' }, { lifecycle: { phase: 'retiring' } },
    { hostId: ' ' }, { path: null }, { id: 'other' }, { projectId: 'other' },
  ]) {
    const saved = { ...environment }
    Object.assign(environment, invalid)
    assert.equal(await query(), 'unavailable')
    Object.assign(environment, saved)
  }
  assert.deepEqual(calls, [])
})

test('discard responses after the environment moves during a probe', async t => {
  const { query, environment } = setup(t, () => { Object.assign(environment, { path: '/other' }) })
  assert.equal(await query(), 'unavailable')
})

test('host failures are unavailable without private diagnostics', async t => {
  const { query } = setup(t, () => { throw new Error('denied /private/path') })
  assert.equal(await query(), 'unavailable')
})

test('catalog accepts only a verified thread context on its primary host', async t => {
  const { calls, catalog } = setup(t)
  assert.deepEqual(await catalog(), { documents: [], partial: false })
  await assert.rejects(catalog({ ...scope, path: '/main' }), { code: 'invalid_input' })
  assert.equal(await catalog({ ...scope, environmentId: 'other' }), 'unavailable')
  assert.deepEqual(calls, [{ method: 'catalog', hostId: 'remote', input: { root: '/linked' } }])
})

test('discard catalogs after a host switch or a failed call', async t => {
  const { catalog, environment } = setup(t, () => { Object.assign(environment, { hostId: 'other' }) })
  assert.equal(await catalog(), 'unavailable')
  const offline = setup(t, () => { throw new Error('private details') })
  assert.equal(await offline.catalog(), 'unavailable')
})
