import { definePreferences } from './bb-settings.ts'
import { reviewProvider } from './review-marker.ts'
import { createHash } from 'node:crypto'
import { restoreNavigation } from './navigation.ts'
import { trackSessions } from './session-tracking.ts'
import { stateKey } from './state-key.ts'
import type { BbPluginApi } from '@get-bb/plugin-sdk'
import { monitorReads } from './watch-reads.ts'
import { queries } from './activation.ts'
import { hostContract, hostSignals } from './host-contract.ts'

async function resolveWorkspace(bb: BbPluginApi, threadId: string, environmentId: string, signal: AbortSignal) {
  const thread = await bb.sdk.threads.get({ threadId, signal })
  if (thread.id !== threadId || thread.environmentId !== environmentId || thread.deletedAt !== null) return

  const env = await bb.sdk.environments.get({ environmentId, signal })
  if (env.id !== environmentId || env.projectId !== thread.projectId ||
      env.status !== 'ready' || env.hostLifecycle !== 'active' || env.lifecycle.phase !== 'active' ||
      !env.path?.trim() || !env.hostId.trim()) return

  return { root: env.path, hostId: env.hostId, projectId: env.projectId, createdAt: thread.createdAt }
}

function navigationKey(input: { threadId: string, environmentId: string }, root: string, hostId: string) {
  const key = stateKey('navigation', { ...input, root, hostId })
  if (!key) throw new Error()
  return createHash('sha256').update(key).digest('hex')
}

export default function plugin(bb: BbPluginApi): void {
  const preferences = definePreferences(bb.settings)
  bb.ui.registerMentionProvider(reviewProvider)
  const host = bb.hosts.experimental_client({ contract: hostContract, experimental_signals: hostSignals })
  const writes = new Map<string, Promise<'saved' | 'unavailable'>>()

  async function scoped<T>(
    { threadId, environmentId }: { threadId: string, environmentId: string },
    signal: AbortSignal,
    operation: (root: string, hostId: string, createdAt: number, projectId: string) => Promise<T>,
  ): Promise<T | 'unavailable'> {
    try {
      const resolve = () => resolveWorkspace(bb, threadId, environmentId, signal)
      const workspace = await resolve()
      if (!workspace) return 'unavailable'
      const { root, hostId, projectId } = workspace
      const result = await operation(root, hostId, workspace.createdAt, projectId)
      const current = await resolve()
      return !signal.aborted && current?.root === root && current.hostId === hostId && current.projectId === projectId
        ? result : 'unavailable'
    } catch {
      return 'unavailable'
    }
  }

  const sessions = trackSessions(bb, host, scoped, navigationKey, preferences)
  bb.rpc.register(queries, {
    activation(input, { experimental_signal: signal }) {
      return sessions.serial(input.threadId, async () => {
        const result = await scoped(input, signal, async (root, hostId) => {
          const status = await host.call('probe', { root }, { hostId, signal })
          const context = { ...input, scopeId: navigationKey(input, root, hostId) }
          if (status === 'empty' || status === 'detected') await sessions.start(context, signal)
          const commit = status === 'empty' ? await sessions.prepareRefresh(context, []) : undefined
          return { status, commit }
        })
        if (result === 'unavailable') return result
        // Mount the inventory on failure so it can retry and show a safe warning.
        if (result.commit && !await result.commit().catch(() => false)) return 'detected' as const
        return result.status
      })
    },
    resolveFile(input, { experimental_signal: signal }) {
      return scoped(input, signal, async (root, hostId, _createdAt, projectId) => {
        if ((input.projectId && input.projectId !== projectId) || (input.hostId && input.hostId !== hostId)) return 'unavailable'
        const result = await host.call('catalog', { root, paths: [input.path] }, { hostId, signal })
        if (result === 'unavailable' || !result.documents.some(file => file.path === input.path)) return 'unavailable'
        return navigationKey(input, root, hostId)
      })
    },
    document(input, { experimental_signal }) {
      const signal = monitors.document(input, experimental_signal)
      return scoped(input, signal, async (root, hostId) => {
        if (navigationKey(input, root, hostId) !== input.scopeId) return 'unavailable' as const
        const result = await host.call('document', { root, path: input.path }, { hostId, signal })
        if (typeof result === 'string' || !result.fileId) return result
        const fileId = createHash('sha256').update(input.scopeId + result.fileId).digest('hex')
        return { ...result, fileId }
      })
    },
    catalog(input, { experimental_signal: signal }) {
      return sessions.serial(input.threadId, async () => {
        const catalog = await scoped(input, signal, async (root, hostId) => {
          const scopeId = navigationKey(input, root, hostId)
          const scan = (paths?: string[]) => host.call('catalog', { root, identities: true, ...paths && { paths } }, { hostId, signal })
          const result = await (monitors.catalog(input)?.read(scopeId, scan) ?? scan())
          if (result === 'unavailable') return result
          const commit = result.partial ? undefined : await sessions.prepareRefresh({ ...input, scopeId }, result.documents)
          const documents = result.documents.map(({ fileId, changeId, ...file }) => file)
          await writes.get(scopeId)
          const settings = await preferences.read()
          const inventory = {
            scopeId, documents, partial: result.partial, commit,
            ...!settings && { settingsUnavailable: true as const },
          }
          try {
            const navigation = restoreNavigation(await bb.storage.kv.get(scopeId), settings)
            return { ...inventory, navigation, storageError: false }
          } catch {
            return { ...inventory, navigation: restoreNavigation(undefined, settings), storageError: true }
          }
        })
        if (catalog === 'unavailable') return catalog
        const { commit, ...inventory } = catalog
        const failed = commit && !await commit().catch(() => false)
        return { ...inventory, ...failed && { sessionError: true as const } }
      })
    },
    async session(input, { experimental_signal: signal }) {
      const result = await sessions.run(input, signal)
      return result === 'skipped' ? 'unavailable' : result
    },
    async clearSession(input, { experimental_signal: signal }) {
      return await sessions.run(input, signal, { action: 'clear' }) === 'unavailable' ? 'unavailable' : 'saved'
    },
    async updateSession(input, { experimental_signal: signal }) {
      return await sessions.run(input, signal, input) === 'unavailable' ? 'unavailable' : 'saved'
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
