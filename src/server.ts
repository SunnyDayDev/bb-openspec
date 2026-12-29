import type { BbPluginApi } from '@get-bb/plugin-sdk'
import { queries } from './activation.ts'
import { hostContract } from './host-contract.ts'

async function resolveWorkspace(bb: BbPluginApi, threadId: string, environmentId: string, signal: AbortSignal) {
  const thread = await bb.sdk.threads.get({ threadId, signal })
  if (thread.id !== threadId || thread.environmentId !== environmentId || thread.deletedAt !== null) return

  const env = await bb.sdk.environments.get({ environmentId, signal })
  if (env.id !== environmentId || env.projectId !== thread.projectId ||
      env.status !== 'ready' || env.hostLifecycle !== 'active' || env.lifecycle.phase !== 'active' ||
      !env.path?.trim() || !env.hostId.trim()) return

  return { root: env.path, hostId: env.hostId, projectId: env.projectId }
}

export default function plugin(bb: BbPluginApi): void {
  const host = bb.hosts.experimental_client({ contract: hostContract })
  async function scoped<T>(
    { threadId, environmentId }: { threadId: string, environmentId: string },
    signal: AbortSignal,
    read: (root: string, hostId: string) => Promise<T>,
  ): Promise<T | 'unavailable'> {
    try {
      const resolve = () => resolveWorkspace(bb, threadId, environmentId, signal)
      const workspace = await resolve()
      if (!workspace) return 'unavailable'
      const { root, hostId, projectId } = workspace
      const result = await read(root, hostId)
      const current = await resolve()
      return current?.root === root && current.hostId === hostId && current.projectId === projectId
        ? result : 'unavailable'
    } catch {
      return 'unavailable'
    }
  }

  bb.rpc.register(queries, {
    activation(input, { experimental_signal: signal }) {
      return scoped(input, signal, (root, hostId) => host.call('probe', { root }, { hostId, signal }))
    },
    catalog(input, { experimental_signal: signal }) {
      return scoped(input, signal, (root, hostId) => host.call('catalog', { root }, { hostId, signal }))
    },
  })
}
