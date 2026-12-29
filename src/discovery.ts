import { lstat, opendir, realpath } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { classify, type DocumentMetadata } from './catalog.ts'

export async function discover(root: string, signal: AbortSignal) {
  if (!isAbsolute(root) || !(await lstat(root)).isDirectory()) return 'unavailable'
  root = await realpath(root)
  const documents: DocumentMetadata[] = []
  async function visit(relative: string) {
    const directory = join(root, relative)
    const before = await lstat(directory)
    if (!before.isDirectory() || await realpath(directory) !== directory) throw new Error('Invalid directory')
    for await (const entry of await opendir(directory)) {
      signal.throwIfAborted()
      const path = relative + '/' + entry.name
      if (entry.isDirectory() && eligibleDirectory(path)) await visit(path)
      if (entry.isFile() && classify(path)) {
        const stats = await lstat(join(root, path))
        if (stats.isFile()) documents.push({ path, mtimeMs: stats.mtimeMs })
      }
    }
    const after = await lstat(directory)
    if (!after.isDirectory() || before.dev !== after.dev || before.ino !== after.ino) {
      throw new Error('Directory changed')
    }
  }
  await visit('openspec')
  return { documents, partial: false }
}

function eligibleDirectory(path: string) {
  const [, area, change, branch] = path.split('/')
  return area === 'specs' ||
    (area === 'changes' && change !== 'archive' && (!branch || branch === 'specs'))
}
