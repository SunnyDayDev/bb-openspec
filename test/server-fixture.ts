import type { TestContext } from 'node:test'
import { createFakePluginHost, makeThreadResponse } from '@get-bb/plugin-sdk/testing'
import { experimental_createHostEntryHarness } from '@get-bb/plugin-sdk/testing/host'
import entry from '../src/host.ts'
import plugin from '../src/server.ts'

export const scope = { threadId: 'thread', environmentId: 'worktree' }

export function setup(t: TestContext, onProbe = () => {}, realWorkspace = false, onDocument?: (signal: AbortSignal) => Promise<unknown>) {
  const host = experimental_createHostEntryHarness(entry)
  t.after(() => host.experimental_dispose())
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
  const calls: { hostId: string, method: string, input: unknown }[] = []
  const watcher = { start: async () => true }
  const { bb, harness } = createFakePluginHost({
    pluginId: 'openspec',
    sdk: {
      subscribe: () => () => {},
      threads: { get: async () => thread, events: { list: async () => [] } },
      environments: { get: async () => ({ ...environment, additionalPaths: [...environment.additionalPaths] }) },
    },
    experimental_callHostRpc({ hostId, method, input, signal }) {
      calls.push({ hostId, method, input })
      onProbe()
      if (method === 'probe' && realWorkspace) return host.experimental_call('probe', input as { root: string })
      if (method === 'catalog' && realWorkspace) {
        return host.experimental_call('catalog', input as { root: string, paths?: string[] })
      }
      if (method === 'watch') return watcher.start()
      if (method === 'unwatch') return null
      if (method === 'document' && onDocument) return onDocument(signal!)
      if (method === 'document' && realWorkspace) {
        return host.experimental_call('document', input as { root: string, path: string })
      }
      if (method === 'document') return { source: 'body', revision: 'a'.repeat(64) }
      return method === 'catalog' ? { documents: [], partial: false } : 'empty'
    },
  })
  t.after(() => harness.lifecycle.dispose())
  const define = t.mock.method(bb.settings, 'define')
  plugin(bb)
  const settings = define.mock.calls[0]?.result
  return { thread, environment, calls, harness, bb, settings, watcher,
    catalog: (input: unknown = scope) => harness.behavior.callRpc('catalog', input),
    query: (input: unknown = scope) => harness.behavior.callRpc('activation', input) }
}

export function completion(seq: number, item: object) {
  return {
    id: 'event-' + seq, seq, createdAt: seq, threadId: scope.threadId, type: 'item/completed',
    data: { item: { type: 'fileChange', id: 'item-' + seq, status: 'completed', approvalStatus: null, ...item } },
  }
}
