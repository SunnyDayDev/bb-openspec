import type { BbPluginApi } from '@get-bb/plugin-sdk'
import { queries } from './activation.ts'
import { hostContract } from './host-contract.ts'

export default function plugin(bb: BbPluginApi): void {
  const host = bb.hosts.experimental_client({ contract: hostContract })
  bb.rpc.register(queries, {
    async activation({ threadId, environmentId }, { experimental_signal: signal }) {
      const thread = await bb.sdk.threads.get({ threadId, signal })
      if (thread.environmentId !== environmentId) return 'unavailable'
      const { path, hostId } = await bb.sdk.environments.get({ environmentId, signal })
      if (!path || !hostId) return 'unavailable'
      return host.call('probe', { root: path }, { hostId, signal })
    },
  })
}
