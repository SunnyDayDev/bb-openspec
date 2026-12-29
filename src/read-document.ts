import { createHash } from 'node:crypto'
import { constants, type BigIntStats } from 'node:fs'
import { lstat, open, realpath } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { classify } from './catalog.ts'
import { sameDirectory } from './host-metadata.ts'

function unchanged(a: BigIntStats, b: BigIntStats) {
  return b.isFile() && a.dev === b.dev && a.ino === b.ino &&
    a.size === b.size && a.ctimeNs === b.ctimeNs && a.mtimeNs === b.mtimeNs
}

export async function readDocument(workspace: string, path: string, signal: AbortSignal) {
  if (!isAbsolute(workspace) || !classify(path)) return 'unavailable'
  const original = await lstat(workspace)
  const root = await realpath(workspace)
  if (!original.isDirectory() || !await sameDirectory(root, original)) return 'unavailable'

  const parts = path.split('/')
  const name = parts.pop()!
  const parents = [{ path: workspace, stats: original }]
  let parent = root
  for (const part of parts) {
    signal.throwIfAborted()
    parent = join(parent, part)
    const stats = await lstat(parent)
    if (!stats.isDirectory()) return 'unavailable'
    parents.push({ path: parent, stats })
  }

  const file = join(parent, name)
  const before = await lstat(file, { bigint: true })
  if (!before.isFile() || await realpath(file) !== file) return 'unavailable'
  let handle
  try {
    handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    if (!unchanged(before, await handle.stat({ bigint: true }))) return 'unavailable'
    const bytes = await handle.readFile({ signal })
    if (!unchanged(before, await handle.stat({ bigint: true })) ||
        !unchanged(before, await lstat(file, { bigint: true })) ||
        await realpath(file) !== file) return 'unavailable'
    for (const { path, stats } of parents) {
      if (!await sameDirectory(path, stats)) return 'unavailable'
    }
    return {
      ...before.nlink === 1n && before.ino > 0n && before.birthtimeNs > 0n && {
        fileId: createHash('sha256').update([before.dev, before.ino, before.birthtimeNs].join('/')).digest('hex'),
      },
      source: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes),
      revision: createHash('sha256').update(bytes).digest('hex'),
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code && ['EIO', 'EBUSY', 'EAGAIN', 'ESTALE', 'EMFILE', 'ENFILE', 'ETIMEDOUT'].includes(code)) {
      return 'temporary'
    }
    throw error
  } finally {
    await handle?.close()
  }
}
