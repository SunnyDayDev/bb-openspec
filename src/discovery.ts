import { lstat, opendir, realpath } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { classify, type DocumentMetadata } from './catalog.ts'

export async function discover(root: string, signal: AbortSignal, remaining = 20_000) {
  if (!isAbsolute(root) || !(await lstat(root)).isDirectory()) return 'unavailable'
  root = await realpath(root)
  let partial = false
  const documents: DocumentMetadata[] = []
  async function visit(relative: string) {
    const directory = join(root, relative)
    const before = await lstat(directory)
    if (!before.isDirectory() || await realpath(directory) !== directory) throw new Error('Invalid directory')
    for await (const entry of await opendir(directory)) {
      signal.throwIfAborted()
      if (remaining-- <= 0) {
        partial = true
        break
      }
      const path = relative + '/' + entry.name
      const start = documents.length
      try {
        if (entry.isDirectory() && eligibleDirectory(path)) await visit(path)
        if (entry.isFile() && classify(path)) {
          const stats = await lstat(join(root, path))
          if (stats.isFile()) documents.push({ path, mtimeMs: stats.mtimeMs })
          else partial = true
        }
      } catch {
        signal.throwIfAborted()
        documents.length = start
        partial = true
      }
    }
    const after = await lstat(directory)
    if (!after.isDirectory() || before.dev !== after.dev || before.ino !== after.ino) {
      throw new Error('Directory changed')
    }
  }
  await visit('openspec')
  return { documents, partial }
}

function eligibleDirectory(path: string) {
  const [, area, change, branch] = path.split('/')
  return area === 'specs' ||
    (area === 'changes' && change !== 'archive' && (!branch || branch === 'specs'))
}
