import { discover } from './discovery.ts'
import { experimental_defineHostEntry } from '@get-bb/plugin-sdk'
import type { Stats } from 'node:fs'
import { lstat, opendir } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { hostContract } from './host-contract.ts'

async function metadata(path: string) {
  try {
    return await lstat(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
    throw error
  }
}

async function sameDirectory(path: string, before: Stats) {
  const after = await metadata(path)
  return after?.isDirectory() && before.dev === after.dev && before.ino === after.ino
}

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

export default experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
    async catalog({ root }, { signal }) {
      try {
        return await discover(root, signal)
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
