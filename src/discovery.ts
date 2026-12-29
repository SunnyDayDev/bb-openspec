import { lstat, opendir, realpath } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { createHash } from 'node:crypto'
import type { Stats } from 'node:fs'
import type { HostDocument } from './catalog-cache.ts'
import { classify } from './catalog.ts'
import { metadata, sameDirectory } from './host-metadata.ts'

function identity(stats: Stats) {
  if (!Number.isSafeInteger(stats.ino) || !stats.ino || !(stats.birthtimeMs > 0)) return
  if (stats.isFile() && stats.nlink !== 1) return
  return createHash('sha256').update(JSON.stringify([stats.dev, stats.ino, stats.birthtimeMs])).digest('hex')
}

export async function discover(
  workspace: string, signal: AbortSignal, remaining = 20_000, paths?: string[], identities = false,
) {
  if (!isAbsolute(workspace)) return 'unavailable'
  const original = await lstat(workspace)
  if (!original.isDirectory()) return 'unavailable'
  const root = await realpath(workspace)
  if (!await sameDirectory(root, original)) return 'unavailable'
  const base = join(root, 'openspec')
  const before = await lstat(base)
  if (!before.isDirectory() || await realpath(base) !== base) return 'unavailable'

  let partial = false
  const documents: HostDocument[] = []

  async function visit(relative: string, marker = false, changeId?: string) {
    const directory = join(root, relative)
    const start = documents.length
    try {
      const initial = await metadata(directory)
      if (marker && !initial?.isDirectory()) return
      if (!initial?.isDirectory() || await realpath(directory) !== directory) {
        partial = true
        return
      }
      if (identities && /^openspec\/changes\/[^/]+$/.test(relative)) changeId = identity(initial)
      try {
        for await (const entry of await opendir(directory)) {
          signal.throwIfAborted()
          if (remaining-- <= 0) {
            partial = true
            break
          }
          const path = relative + '/' + entry.name
          if (entry.isDirectory() && eligibleDirectory(path)) await visit(path, false, changeId)
          if (entry.isFile() && classify(path)) await record(path, changeId)
        }
      } catch {
        signal.throwIfAborted()
        partial = true
      }
      if (await sameDirectory(directory, initial)) return
    } catch {
      signal.throwIfAborted()
    }
    // A changed directory invalidates all descendants, including earlier results.
    documents.length = start
    partial = true
  }

  async function record(path: string, changeId?: string) {
    try {
      const stats = await lstat(join(root, path))
      if (stats.isFile()) {
        documents.push({
          path, mtimeMs: stats.mtimeMs, ...identities && { fileId: identity(stats), changeId },
        })
        return
      }
    } catch {
      signal.throwIfAborted()
    }
    partial = true
  }

  async function inspect(path: string) {
    const start = documents.length
    try {
      const parents = []
      const parts = path.split('/')
      let directory = base
      for (const part of parts.slice(1, -1)) {
        signal.throwIfAborted()
        directory = join(directory, part)
        const stats = await metadata(directory)
        if (!stats?.isDirectory() || await realpath(directory) !== directory) return
        parents.push({ directory, stats })
      }
      const changeId = identities && parts[1] === 'changes' && parents[1] ? identity(parents[1].stats) : undefined
      const target = await metadata(join(root, path))
      if (target?.isDirectory() && eligibleDirectory(path)) await visit(path, false, changeId)
      if (target?.isFile() && classify(path)) await record(path, changeId)
      for (const parent of parents) {
        if (!await sameDirectory(parent.directory, parent.stats)) {
          documents.length = start
          partial = true
          return
        }
      }
    } catch {
      signal.throwIfAborted()
      documents.length = start
      partial = true
    }
  }

  if (paths) {
    for (const path of paths) await inspect(path)
  } else {
    await visit('openspec/specs', true)
    await visit('openspec/changes', true)
  }
  if (!await sameDirectory(base, before) || !await sameDirectory(workspace, original)) return 'unavailable'
  return { documents, partial }
}

function eligibleDirectory(path: string) {
  const [, area, change, branch] = path.split('/')
  return area === 'specs' || (change !== 'archive' && (!branch || branch === 'specs'))
}
