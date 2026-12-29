import { createHash } from 'node:crypto'
import { restoreNavigation } from './navigation.ts'
import { Membership } from './session.ts'
import { stateKey } from './state-key.ts'
import type { BbPluginApi } from '@get-bb/plugin-sdk'
import { monitorReads } from './watch-reads.ts'
import { membership, queries } from './activation.ts'
import { hostContract, hostSignals } from './host-contract.ts'

async function resolveWorkspace(bb: BbPluginApi, threadId: string, environmentId: string, signal: AbortSignal) {
  const thread = await bb.sdk.threads.get({ threadId, signal })
  if (thread.id !== threadId || thread.environmentId !== environmentId || thread.deletedAt !== null) return

  const env = await bb.sdk.environments.get({ environmentId, signal })
  if (env.id !== environmentId || env.projectId !== thread.projectId ||
      env.status !== 'ready' || env.hostLifecycle !== 'active' || env.lifecycle.phase !== 'active' ||
      !env.path?.trim() || !env.hostId.trim()) return

  return { root: env.path, hostId: env.hostId, projectId: env.projectId }
}

function navigationKey(input: { threadId: string, environmentId: string }, root: string, hostId: string) {
  const key = stateKey('navigation', { ...input, root, hostId })
  if (!key) throw new Error()
  return createHash('sha256').update(key).digest('hex')
}

export default function plugin(bb: BbPluginApi): void {
  const host = bb.hosts.experimental_client({ contract: hostContract, experimental_signals: hostSignals })
  async function load(scopeId: string) {
    return Membership.restore(membership.optional().parse(await bb.storage.kv.get('session/' + scopeId)))
  }

  const writes = new Map<string, Promise<'saved' | 'unavailable'>>()

  async function scoped<T>(
    { threadId, environmentId }: { threadId: string, environmentId: string },
    signal: AbortSignal,
    operation: (root: string, hostId: string) => Promise<T>,
  ): Promise<T | 'unavailable'> {
    try {
      const resolve = () => resolveWorkspace(bb, threadId, environmentId, signal)
      const workspace = await resolve()
      if (!workspace) return 'unavailable'
      const { root, hostId, projectId } = workspace
      const result = await operation(root, hostId)
      const current = await resolve()
      return !signal.aborted && current?.root === root && current.hostId === hostId && current.projectId === projectId
        ? result : 'unavailable'
    } catch {
      return 'unavailable'
    }
  }

  bb.rpc.register(queries, {
    activation(input, { experimental_signal: signal }) {
      return scoped(input, signal, (root, hostId) => host.call('probe', { root }, { hostId, signal }))
    },
    document(input, { experimental_signal }) {
      const signal = monitors.document(input, experimental_signal)
      return scoped(input, signal, async (root, hostId) => {
        if (navigationKey(input, root, hostId) !== input.scopeId) return 'unavailable' as const
        return host.call('document', { root, path: input.path }, { hostId, signal })
      })
    },
    catalog(input, { experimental_signal: signal }) {
      return scoped(input, signal, async (root, hostId) => {
        const scopeId = navigationKey(input, root, hostId)
        const scan = (paths?: string[]) => host.call('catalog', paths ? { root, paths } : { root }, { hostId, signal })
        const result = await (monitors.catalog(input)?.read(scopeId, scan) ?? scan())
        if (result === 'unavailable') return result
        await writes.get(scopeId)
        try {
          const navigation = restoreNavigation(await bb.storage.kv.get(scopeId))
          return { ...result, scopeId, navigation, storageError: false }
        } catch {
          return { ...result, scopeId, navigation: restoreNavigation(undefined), storageError: true }
        }
      })
    },
    session(input, { experimental_signal: signal }) {
      return scoped(input, signal, async (root, hostId) => {
        if (navigationKey(input, root, hostId) !== input.scopeId) return 'unavailable' as const
        return (await load(input.scopeId)).snapshot()
      })
    },
    async updateSession(input, { experimental_signal: signal }) {
      const { action, scopeId, path } = input
      const verified = await scoped(input, signal, async (root, hostId) => {
        if (navigationKey(input, root, hostId) !== scopeId) return false
        if (action === 'detach') return true
        const result = await host.call('catalog', { root, paths: [path] }, { hostId, signal })
        return result !== 'unavailable' && result.documents.some(file => file.path === path)
      })
      if (verified !== true) return 'unavailable'
      try {
        const session = await load(scopeId)
        session[action](path)
        await bb.storage.kv.set('session/' + scopeId, session.snapshot())
      } catch {
        return 'unavailable'
      }
      bb.rpc.experimental_invalidate(queries.session.tags(input))
      return 'saved'
    },
    async saveNavigation(input, { experimental_signal: signal }) {
      const { scopeId } = input
      const previous = writes.get(scopeId)
      const save = async () => {
        await previous
        return scoped(input, signal, async (root, hostId) => {
          const key = navigationKey(input, root, hostId)
          if (key !== scopeId) return 'unavailable' as const
          await bb.storage.kv.set(key, input.navigation)
          return 'saved' as const
        })
      }
      const pending = save()
      writes.set(scopeId, pending)
      try {
        return await pending
      } finally {
        if (writes.get(scopeId) === pending) writes.delete(scopeId)
      }
    },
  })
  const monitors = monitorReads(bb, host, resolveWorkspace, navigationKey)
}
