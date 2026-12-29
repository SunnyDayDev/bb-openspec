import { createHash } from 'node:crypto'
import { sessionStore } from './session-store.ts'
import type { BbPluginApi, ExperimentalHostClient } from '@get-bb/plugin-sdk'
import { queries, type Scope } from './activation.ts'
import { classify } from './catalog.ts'
import type { hostContract, hostSignals } from './host-contract.ts'
import type { HostDocument } from './catalog-cache.ts'
import type { definePreferences } from './bb-settings.ts'
import { Membership } from './session.ts'

type Context = Scope & { scopeId: string }
type Action = { path: string, action: 'attach' | 'detach' | 'review' } | { action: 'clear' }
type Scoped = <T>(input: Scope, signal: AbortSignal,
  operation: (root: string, hostId: string, createdAt: number) => Promise<T>) => Promise<T | 'unavailable'>

type EventRow = Awaited<ReturnType<BbPluginApi['sdk']['threads']['events']['list']>>[number]

type Candidates = Map<string, string[]>

function collectEdit(row: EventRow, root: string, candidates: Candidates, enabled: boolean) {
  if (row.type !== 'item/completed') return
  const { item } = row.data
  if (item.type !== 'fileChange' || item.status !== 'completed' || item.error || item.approvalStatus || !item.id) return
  const identity = JSON.stringify([row.data.providerThreadId, row.scope, item.id])
  const token = createHash('sha256').update(identity).digest('hex')
  if (candidates.has(token)) return
  const paths: string[] = []

  const windows = /^[a-z]:[\\/]/i.test(root)
  const slash = (path: string) => windows ? path.replaceAll('\\', '/') : path
  const prefix = slash(root).replace(/\/?$/, '/')
  for (const change of item.changes) {
    if (change.kind !== 'add' && change.kind !== 'update') continue
    const destination = slash(change.movePath ?? change.path)
    const path = destination.startsWith(prefix) ? destination.slice(prefix.length) : destination
    if (classify(path)) paths.push(path)
  }
  // Keep ignored identities so a replay with a later timestamp cannot attach them.
  if (paths.length) candidates.set(token, enabled ? paths : [])
}

async function edits(
  bb: BbPluginApi, threadId: string, root: string, signal: AbortSignal,
  createdAt: number, enabledAfter: () => number, afterSeq?: number,
) {
  const request = { threadId, types: ['item/completed'] as const, signal }
  const events = bb.sdk.threads.events
  const candidates: Candidates = new Map()
  if (afterSeq === undefined) {
    const [head] = await events.list({ ...request, order: 'desc', limit: 1 })
    return { seq: head?.seq ?? 0, candidates }
  }
  let seq = afterSeq
  let head
  do {
    const rows = await events.list({ ...request, order: 'asc', afterSeq: seq, limit: 100 })
    for (const row of rows) {
      if (!Number.isSafeInteger(row.seq) || row.seq <= seq) throw new Error()
      if (head && row.seq > head.seq) break
      seq = row.seq
      if (row.threadId === threadId && row.createdAt > createdAt) {
        collectEdit(row, root, candidates, row.createdAt > enabledAfter())
      }
    }
    if (rows.length < 100) break
    // Freeze the upper bound before fetching more pages in a busy thread.
    if (!head) [head] = await events.list({ ...request, order: 'desc', limit: 1 })
  } while (head && seq < head.seq)
  return { seq, candidates }
}

export function trackSessions(
  bb: BbPluginApi, host: ExperimentalHostClient<typeof hostContract, typeof hostSignals>,
  scoped: Scoped, workspaceKey: (input: Scope, root: string, hostId: string) => string,
  preferences: ReturnType<typeof definePreferences>,
) {
  const store = sessionStore(bb.storage.kv)
  const active = new Map<string, Context & { seq?: number }>()
  const pending = new Map<string, Promise<unknown>>()
  const lifecycle = new AbortController()
  bb.onDispose(() => lifecycle.abort())

  let tracking = { enabled: true, resumedAt: 0 }
  preferences.onTrackingChange(enabled => {
    tracking = { enabled, resumedAt: enabled ? Date.now() : 0 }
    for (const context of active.values()) bb.rpc.experimental_invalidate(queries.session.tags(context))
  })

  let subscribed = false
  function observeHistory() {
    if (subscribed) return
    const release = bb.sdk.subscribe({
      event: 'thread:changed',
      callback({ id, changes }) {
        if (!changes.some(change => change === 'history-rewritten' || change === 'environment-changed' ||
            change === 'history-compacted')) return
        for (const [threadId, context] of active) {
          if (id && id !== threadId) continue
          active.set(threadId, { ...context, seq: undefined })
          bb.rpc.experimental_invalidate(queries.session.tags(context))
        }
      },
    })
    bb.onDispose(release)
    subscribed = true
  }

  async function reconcile(input: Context, signal: AbortSignal, update?: Action) {
    const { scopeId, threadId } = input
    const storage = store.workspace(input)
    const current = active.get(threadId)
    const result = await scoped(input, signal, async (root, hostId, createdAt) => {
      if (workspaceKey(input, root, hostId) !== scopeId) throw new Error()
      const initial = tracking
      const settings = await preferences.read()
      // A settings change can land while a page of completions is in flight.
      const enabledAfter = () => {
        const enabled = initial === tracking ? settings?.attachOnAgentEdit : tracking.enabled
        return settings && enabled ? tracking.resumedAt : Infinity
      }
      if (update?.action === 'review') {
        if (!settings) return 'settings-unavailable' as const
        if (!settings.attachOnReview) return 'skipped' as const
      }
      const saved = await storage.read()
      const session = Membership.restore(saved)
      const recent = saved?.recent ?? []
      const pages = saved?.pages ?? 0
      const cursor = current?.scopeId === scopeId ? current.seq : undefined
      let batch
      try {
        observeHistory()
        batch = await edits(bb, threadId, root, signal, createdAt, enabledAfter, cursor)
      } catch {
        // History cannot establish continuity. Start at a fresh head next time.
      }
      const candidates = batch?.candidates ?? new Map<string, string[]>()
      await storage.filterReplay(candidates, recent, pages)
      const paths = new Set<string>()
      for (const [token, files] of candidates) {
        recent.push(token)
        for (const file of files) paths.add(file)
      }
      if (update?.action === 'clear') {
        paths.clear()
        session.clear()
      }
      const targets = new Set(paths)
      const adding = update?.action === 'attach' || update?.action === 'review'
      if (adding) targets.add(update.path)
      let documents: HostDocument[] = []
      if (targets.size) {
        const scan = await host.call('catalog', { root, paths: [...targets], identities: true }, { hostId, signal })
        documents = scan === 'unavailable' ? [] : scan.documents
        const verified = new Set(documents.map(file => file.path))
        if (adding && !verified.has(update.path)) throw new Error()
        for (const path of paths) if (!verified.has(path)) paths.delete(path)
      }
      for (const path of paths) session.touch(path)
      if (update?.action === 'review') session.touch(update.path)
      else if (update && update.action !== 'clear') session[update.action](update.path)
      session.remember(documents)
      return {
        session, recent, pages, settingsUnavailable: !settings, trackingDisabled: enabledAfter() === Infinity,
        seq: batch?.seq, changed: !!update || candidates.size > 0,
      }
    })
    if (active.get(threadId) !== current || lifecycle.signal.aborted) return 'unavailable' as const
    if (result === 'skipped') return result
    if (result === 'settings-unavailable') return 'unavailable' as const
    if (result === 'unavailable') {
      if (!signal.aborted && current?.scopeId === scopeId) active.set(threadId, { ...current, seq: undefined })
      return result
    }
    if (result.changed) await storage.save(result.session, result.recent, result.pages)
    const snapshot = result.session.snapshot()
    const unavailable = result.seq === undefined
    if (result.changed || (current && unavailable !== (current.seq === undefined))) {
      bb.rpc.experimental_invalidate(queries.session.tags(input))
    }
    if (active.get(threadId) === current) {
      active.set(threadId, { threadId, environmentId: input.environmentId, scopeId, seq: result.seq })
    }
    if (result.settingsUnavailable) return { ...snapshot, settingsUnavailable: true as const }
    if (result.trackingDisabled) return { ...snapshot, trackingDisabled: true as const }
    return unavailable ? { ...snapshot, historyUnavailable: true as const } : snapshot
  }

  function serial<T>(threadId: string, operation: () => Promise<T>) {
    const next = Promise.resolve(pending.get(threadId))
      .then(operation)
      .catch(() => 'unavailable' as const)
      .finally(() => { if (pending.get(threadId) === next) pending.delete(threadId) })
    pending.set(threadId, next)
    return next
  }

  function run(input: Context, signal: AbortSignal, update?: Action) {
    return serial(input.threadId, () => reconcile(input, signal, update))
  }

  // Prepare inside the verified read, then commit in the same queue after scope revalidation.
  async function prepareRefresh(input: Context, documents: HostDocument[]) {
    const storage = store.workspace(input)
    try {
      const saved = await storage.read()
      if (!saved) return
      const session = Membership.restore(saved)
      if (!session.reconcile(documents)) return
      return async () => {
        await storage.save(session, saved.recent, saved.pages)
        bb.rpc.experimental_invalidate(queries.session.tags(input))
        return true
      }
    } catch {
      return async () => false
    }
  }

  bb.events.on('thread.deleted', async ({ thread }) => {
    active.delete(thread.id)
    await serial(thread.id, async () => {
      active.delete(thread.id)
      try {
        await store.retire(thread.id)
      } catch {
        // Deleting by prefix is idempotent even after partial cleanup.
        await store.retire(thread.id)
      }
    })
  })
  bb.events.on('thread.archived', ({ thread }) => { active.delete(thread.id) })
  bb.events.on('experimental_thread.events', async ({ thread }) => {
    const context = active.get(thread.id)
    if (!context) return
    if (context.environmentId !== thread.environmentId) {
      active.delete(thread.id)
      bb.rpc.experimental_invalidate(queries.session.tags(context))
      return
    }
    const result = await run(context, lifecycle.signal)
    if (result === 'unavailable' && !lifecycle.signal.aborted) {
      bb.rpc.experimental_invalidate(queries.session.tags(context))
    }
  })
  return {
    run, serial, prepareRefresh,
    async start(input: Context, signal: AbortSignal) {
      if (active.get(input.threadId)?.scopeId !== input.scopeId) await reconcile(input, signal)
    },
  }
}
