import { lstat, opendir, realpath } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { classify, type DocumentMetadata } from './catalog.ts'
import { metadata, sameDirectory } from './host-metadata.ts'

export async function discover(workspace: string, signal: AbortSignal, remaining = 20_000) {
  if (!isAbsolute(workspace)) return 'unavailable'
  const original = await lstat(workspace)
  if (!original.isDirectory()) return 'unavailable'
  const root = await realpath(workspace)
  if (!await sameDirectory(root, original)) return 'unavailable'
  const base = join(root, 'openspec')
  const before = await lstat(base)
  if (!before.isDirectory() || await realpath(base) !== base) return 'unavailable'

  let partial = false
  const documents: DocumentMetadata[] = []

  async function visit(relative: string, marker = false) {
    const directory = join(root, relative)
    const start = documents.length
    try {
      const initial = await metadata(directory)
      if (marker && !initial?.isDirectory()) return
      if (!initial?.isDirectory() || await realpath(directory) !== directory) {
        partial = true
        return
      }
      try {
        for await (const entry of await opendir(directory)) {
          signal.throwIfAborted()
          if (remaining-- <= 0) {
            partial = true
            break
          }
          const path = relative + '/' + entry.name
          if (entry.isDirectory() && eligibleDirectory(path)) await visit(path)
          if (entry.isFile() && classify(path)) await record(path)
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

  async function record(path: string) {
    try {
      const stats = await lstat(join(root, path))
      if (stats.isFile()) {
        documents.push({ path, mtimeMs: stats.mtimeMs })
        return
      }
    } catch {
      signal.throwIfAborted()
    }
    partial = true
  }

  await visit('openspec/specs', true)
  await visit('openspec/changes', true)
  if (!await sameDirectory(base, before) || !await sameDirectory(workspace, original)) return 'unavailable'
  return { documents, partial }
}

function eligibleDirectory(path: string) {
  const [, area, change, branch] = path.split('/')
  return area === 'specs' || (change !== 'archive' && (!branch || branch === 'specs'))
}
