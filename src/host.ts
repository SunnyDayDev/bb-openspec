import { readDocument } from './read-document.ts'
import { classify } from './catalog.ts'
import { taskProgress } from './task-progress.ts'
import { discover } from './discovery.ts'
import { experimental_defineHostEntry } from '@get-bb/plugin-sdk'
import { metadata, sameDirectory } from './host-metadata.ts'
import { lstat, opendir } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { hostContract } from './host-contract.ts'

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
    if (snapshot === 'unavailable') return
    signal.throwIfAborted()
    return taskProgress(snapshot.source.replace(/\r\n?/g, '\n'))?.overall
  } catch {
    // A failed checklist read or parse does not invalidate discovery.
    signal.throwIfAborted()
  }
}

export default experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
    async document({ root, path }, { signal }) {
      try {
        return await readDocument(root, path, signal)
      } catch {
        return 'unavailable'
      }
    },
    async catalog({ root }, { signal }) {
      try {
        const result = await discover(root, signal)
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
