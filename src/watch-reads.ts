import { randomUUID } from 'node:crypto'
import type { BbPluginApi, ExperimentalHostClient } from '@get-bb/plugin-sdk'
import type { hostContract, hostSignals } from './host-contract.ts'
import { queries, readTag, type Scope } from './activation.ts'

type Host = ExperimentalHostClient<typeof hostContract, typeof hostSignals>
type Resolve = (bb: BbPluginApi, thread: string, env: string, signal: AbortSignal) =>
  Promise<{ hostId: string, root: string, projectId: string } | undefined>

interface Observer {
  scope: Scope
  tag: string
  hostId?: string
  id?: string
  signal: AbortSignal
}

export function monitorReads(bb: BbPluginApi, host: Host, resolve: Resolve) {
  const active = new Map<string, Observer>()

  function release(hostId: string, id: string) {
    void host.call('unwatch', { id }, { hostId }).catch(() => {})
  }

  function stop(observer: Observer) {
    if (active.get(observer.tag) !== observer) return
    active.delete(observer.tag)
    if (observer.id && observer.hostId) release(observer.hostId, observer.id)
    observer.id = undefined
  }

  async function connect(observer: Observer) {
    const { scope, tag, signal } = observer
    const current = () => resolve(bb, scope.threadId, scope.environmentId, signal)
    const id = observer.id = randomUUID()
    try {
      const workspace = await current()
      if (!workspace || id !== observer.id) return
      const { root, hostId, projectId } = workspace
      observer.hostId = hostId
      const started = await host.call('watch', { root, id }, { hostId, signal })
      if (id !== observer.id) {
        if (started) release(hostId, id)
        return
      }
      if (!started) return
      const next = await current()
      if (id !== observer.id) return
      if (next?.root !== root || next.hostId !== hostId || next.projectId !== projectId) {
        release(hostId, id)
        observer.id = undefined
      }
    } catch {
      if (id !== observer.id) return
      if (observer.hostId) release(observer.hostId, id)
      observer.id = undefined
    } finally {
      // Cover changes between the initial query and native watch readiness.
      if (active.get(tag) === observer && (!observer.id || id === observer.id)) {
        bb.rpc.experimental_invalidate([tag])
      }
    }
  }

  bb.onDispose(host.experimental_onSignal('files', ({ hostId, payload }) => {
    for (const observer of active.values()) {
      if (observer.id !== payload.id || observer.hostId !== hostId) continue
      bb.rpc.experimental_invalidate([observer.tag])
    }
  }))
  bb.onDispose(host.experimental_onWorkerExit(({ hostId }) => {
    for (const observer of active.values()) {
      if (observer.hostId === hostId) void connect(observer)
    }
  }))

  function retire(matches: (observer: Observer) => boolean) {
    for (const observer of active.values()) {
      if (!matches(observer)) continue
      stop(observer)
      bb.rpc.experimental_invalidate([observer.tag])
    }
  }
  bb.events.on('thread.deleted', ({ thread }) => retire(o => o.scope.threadId === thread.id))
  bb.events.on('experimental_environment.removed', ({ removal }) =>
    retire(o => o.scope.environmentId === removal.environmentId))
  bb.events.on('experimental_host.deleted', ({ host }) => retire(o => o.hostId === host.id))

  bb.rpc.experimental_whileWatched('activation', (read, signal) => {
    const parsed = queries.activation.input.safeParse('input' in read ? read.input : null)
    if (!parsed.success || signal.aborted) return
    const scope = parsed.data
    const tag = readTag('activation', scope)
    const observer = { scope, tag, signal }
    active.set(tag, observer)
    signal.addEventListener('abort', () => stop(observer), { once: true })
    return connect(observer)
  })
}
