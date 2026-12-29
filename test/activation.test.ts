import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { createFakePluginHost, makeThreadResponse } from '@get-bb/plugin-sdk/testing'
import plugin from '../src/server.ts'

const scope = { threadId: 'thread', environmentId: 'worktree' }

function setup(t: TestContext) {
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
      return 'empty'
    },
  })
  t.after(() => harness.lifecycle.dispose())
  plugin(bb)
  return { calls, query: (input: unknown = scope) => harness.behavior.callRpc('activation', input) }
}

test('probe the explicit host and primary worktree, excluding additional paths', async t => {
  const { calls, query } = setup(t)
  assert.equal(await query(), 'empty')
  assert.deepEqual(calls, [{ method: 'probe', hostId: 'remote', input: { root: '/linked' } }])
})
