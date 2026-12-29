import { lstat, opendir } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { classify, type DocumentMetadata } from './catalog.ts'

export async function discover(root: string, signal: AbortSignal) {
  if (!isAbsolute(root) || !(await lstat(root)).isDirectory()) return 'unavailable'
  const documents: DocumentMetadata[] = []
  async function visit(relative: string) {
    const directory = join(root, relative)
    if (!(await lstat(directory)).isDirectory()) return
    for await (const entry of await opendir(directory)) {
      signal.throwIfAborted()
      const path = relative + '/' + entry.name
      if (entry.isDirectory()) await visit(path)
      if (entry.isFile() && classify(path)) {
        const stats = await lstat(join(root, path))
        if (stats.isFile()) documents.push({ path, mtimeMs: stats.mtimeMs })
      }
    }
  }
  await visit('openspec')
  return { documents, partial: false }
}
