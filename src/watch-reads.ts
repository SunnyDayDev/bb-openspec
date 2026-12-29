import { CatalogCache } from './catalog-cache.ts'
import { catalogHint } from './monitoring.ts'
import { randomUUID } from 'node:crypto'
import type { BbPluginApi, ExperimentalHostClient } from '@get-bb/plugin-sdk'
import type { hostContract, hostSignals } from './host-contract.ts'
import { queries, readTag, type Scope, type DocumentInput } from './activation.ts'

type Host = ExperimentalHostClient<typeof hostContract, typeof hostSignals>
type Resolve = (bb: BbPluginApi, thread: string, env: string, signal: AbortSignal) =>
  Promise<{ hostId: string, root: string, projectId: string } | undefined>

interface Observer {
  scope: Scope | DocumentInput
  confirmed: boolean
  reconnecting?: boolean
  pending?: AbortController
  tag: string
  catalog?: CatalogCache
  hostId?: string
  id?: string
  signal: AbortSignal
}

export function monitorReads(
  bb: BbPluginApi, host: Host, resolve: Resolve,
  workspaceKey: (scope: Scope, root: string, hostId: string) => string,
) {
  const active = new Map<string, Observer>()

  function release(hostId: string, id: string) {
    void host.call('unwatch', { id }, { hostId }).catch(() => {})
  }

  function stop(observer: Observer) {
    if (active.get(observer.tag) !== observer) return
    active.delete(observer.tag)
    observer.pending?.abort()
    if (observer.id && observer.hostId) release(observer.hostId, observer.id)
    observer.id = undefined
  }

  async function connect(observer: Observer) {
    const { scope, tag, signal } = observer
    const current = () => resolve(bb, scope.threadId, scope.environmentId, signal)
    observer.catalog?.invalidate()
    observer.pending?.abort()
    observer.pending = undefined
    observer.confirmed = false
    const id = observer.id = randomUUID()
    try {
      const workspace = await current()
      if (!workspace || id !== observer.id) return
      const { root, hostId, projectId } = workspace
      if ('path' in scope && scope.scopeId !== workspaceKey(scope, root, hostId)) return
      observer.hostId = hostId
      const started = await host.call('watch', { root, id }, { hostId, signal })
      if (id !== observer.id) {
        if (started) release(hostId, id)
        return
      }
      if (!started) {
        observer.id = undefined
        return
      }
      const next = await current()
      if (id !== observer.id) return
      if (next?.root !== root || next.hostId !== hostId || next.projectId !== projectId) {
        release(hostId, id)
        observer.id = undefined
        return
      }
      observer.confirmed = true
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
      if (!observer.confirmed || observer.id !== payload.id || observer.hostId !== hostId) continue
      if (payload.kind === 'changed') observer.reconnecting = false
      const { scope } = observer
      if ('path' in scope) {
        if (payload.kind === 'changed' && !payload.paths.some(path =>
          scope.path === path || scope.path.startsWith(path + '/'))) continue
        observer.pending?.abort()
        observer.pending = undefined
      }
      if (observer.catalog) {
        const paths = payload.kind === 'changed' ? payload.paths.filter(catalogHint) : undefined
        if (paths?.length === 0) continue
        observer.catalog.invalidate(paths)
      }
      bb.rpc.experimental_invalidate([observer.tag])
    }
  }))
  bb.onDispose(host.experimental_onWorkerExit(({ hostId }) => {
    for (const observer of active.values()) {
      if (observer.hostId !== hostId) continue
      observer.hostId = undefined
      observer.id = undefined
      if (observer.reconnecting) {
        // A crashing worker must not be restarted by its own exit notification forever.
        observer.catalog?.invalidate()
        observer.pending?.abort()
        observer.pending = undefined
        bb.rpc.experimental_invalidate([observer.tag])
      } else {
        observer.reconnecting = true
        void connect(observer)
      }
    }
  }))

  function retire(matches: (observer: Observer) => boolean) {
    for (const observer of active.values()) {
      if (!matches(observer)) continue
      stop(observer)
      bb.rpc.experimental_invalidate([observer.tag])
    }
  }
  bb.events.on('thread.archived', ({ thread }) => retire(o => o.scope.threadId === thread.id))
  bb.events.on('thread.deleted', ({ thread }) => retire(o => o.scope.threadId === thread.id))
  bb.events.on('experimental_environment.removed', ({ removal }) =>
    retire(o => o.scope.environmentId === removal.environmentId))
  bb.events.on('experimental_host.deleted', ({ host }) => retire(o => o.hostId === host.id))

  for (const method of ['activation', 'catalog', 'document'] as const) {
    bb.rpc.experimental_whileWatched(method, (read, signal) => {
      const parsed = queries[method].input.safeParse('input' in read ? read.input : null)
      if (!parsed.success || signal.aborted) return
      const scope = parsed.data
      const tag = readTag(method, scope)
      const catalog = method === 'catalog' ? new CatalogCache() : undefined
      const observer = { scope, tag, signal, catalog, confirmed: false }
      active.set(tag, observer)
      signal.addEventListener('abort', () => stop(observer), { once: true })
      return connect(observer)
    })
  }
  return {
    document(input: DocumentInput, signal: AbortSignal) {
      const observer = active.get(readTag('document', input))
      if (!observer) return signal
      observer.pending ??= new AbortController()
      return AbortSignal.any([signal, observer.pending.signal])
    },
    catalog: (scope: Scope) => active.get(readTag('catalog', scope))?.catalog,
  }
}
