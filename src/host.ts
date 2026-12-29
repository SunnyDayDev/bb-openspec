import { readDocument } from './read-document.ts'
import { classify } from './catalog.ts'
import { taskProgress } from './task-progress.ts'
import { discover } from './discovery.ts'
import { relevant } from './monitoring.ts'
import { experimental_defineHostEntry, type ExperimentalHostWatchSubscription } from '@get-bb/plugin-sdk'
import { metadata, sameDirectory } from './host-metadata.ts'
import { lstat, opendir } from 'node:fs/promises'
import { isAbsolute, join, relative, sep } from 'node:path'
import { hostContract, hostSignals } from './host-contract.ts'

async function isEmpty(path: string) {
  try {
    const directory = await opendir(path, { bufferSize: 1 })
    try {
      return await directory.read() === null
    } finally {
      await directory.close()
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'EACCES' || code === 'EPERM') return undefined
    throw error
  }
}

async function inspectMarkers(path: string) {
  let found = false
  for (const name of ['specs', 'changes']) {
    const marker = join(path, name)
    const before = await metadata(marker)
    if (!before?.isDirectory()) continue
    found = true
    const empty = await isEmpty(marker)
    if (!await sameDirectory(marker, before)) return 'unavailable'
    if (!empty) return 'detected'
  }
  if (found) return 'empty'
  for (const name of ['config.yaml', 'config.yml']) {
    if ((await metadata(join(path, name)))?.isFile()) return 'empty'
  }
  return 'absent'
}

async function readCounts(root: string, path: string, signal: AbortSignal) {
  try {
    const snapshot = await readDocument(root, path, signal)
    if (typeof snapshot === 'string') return
    signal.throwIfAborted()
    return taskProgress(snapshot.source.replace(/\r\n?/g, '\n'))?.overall
  } catch {
    // A failed checklist read or parse does not invalidate discovery.
    signal.throwIfAborted()
  }
}

interface Registration {
  subscription?: ExperimentalHostWatchSubscription
}

const watches = new Map<string, Registration>()

async function release(id: string) {
  const watch = watches.get(id)
  watches.delete(id)
  try {
    await watch?.subscription?.dispose()
  } catch {
    // The callback is detached. Keep native diagnostics on the host.
  }
  return null
}

export default experimental_defineHostEntry({
  experimental_signals: hostSignals,
  async dispose() {
    await Promise.allSettled([...watches.keys()].map(release))
  },
  contract: hostContract,
  handlers: {
    unwatch: ({ id }) => release(id),
    async watch({ root, id }, context) {
      if (watches.has(id)) return false
      const registration: Registration = {}
      watches.set(id, registration)
      const current = () => watches.get(id) === registration
      try {
        if (!isAbsolute(root) || !(await lstat(root)).isDirectory() || !current()) return false
        const subscription = await context.experimental_watch({
          rootPath: root,
          ignoredPaths: ['!(openspec)', '!(openspec)/**', 'openspec/changes/archive'],
          debounceMs: 100, maxWaitMs: 500,
        }, async event => {
          if (!current() || !registration.subscription || context.lifecycle.signal.aborted) return
          if (event.kind !== 'changed') {
            return context.experimental_emitSignal('files', { id, kind: event.kind })
          }
          const paths = new Set<string>()
          for (const change of event.changes) {
            const path = (isAbsolute(change.path) ? relative(root, change.path) : change.path)
              .split(sep).join('/')
            if (relevant(path)) paths.add(path)
          }
          if (!paths.size) return
          const batch = { id, kind: 'changed' as const, paths: [...paths] }
          await context.experimental_emitSignal('files', Buffer.byteLength(JSON.stringify(batch)) > 60_000
            ? { id, kind: 'rescan-required' } : batch)
        })
        if (!current() || context.signal.aborted || context.lifecycle.signal.aborted) {
          await subscription.dispose()
          return false
        }
        registration.subscription = subscription
        return true
      } catch {
        return false
      } finally {
        if (!registration.subscription && current()) watches.delete(id)
      }
    },
    async document({ root, path }, { signal }) {
      try {
        return await readDocument(root, path, signal)
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code
        if (code === 'ENOENT' && isAbsolute(root) && (await lstat(root).catch(() => null))?.isDirectory()) {
          return 'missing'
        }
        return 'unavailable'
      }
    },
    async catalog({ root, paths, identities }, { signal }) {
      try {
        const result = await discover(root, signal, undefined, paths, identities)
        if (result === 'unavailable') return result
        for (const file of result.documents) {
          if (classify(file.path)?.kind !== 'tasks') continue
          const counts = await readCounts(root, file.path, signal)
          if (counts) file.progress = counts
        }
        return result
      } catch {
        return 'unavailable'
      }
    },
    async probe({ root }) {
      try {
        if (!isAbsolute(root) || !(await lstat(root)).isDirectory()) return 'unavailable'
        const path = join(root, 'openspec')
        const before = await metadata(path)
        if (!before?.isDirectory()) return 'absent'
        const result = await inspectMarkers(path)
        return await sameDirectory(path, before) ? result : 'unavailable'
      } catch {
        return 'unavailable'
      }
    },
  },
})
