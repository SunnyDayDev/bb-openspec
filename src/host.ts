import { experimental_defineHostEntry } from '@get-bb/plugin-sdk'
import { lstat } from 'node:fs/promises'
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

async function inspectMarkers(path: string) {
  for (const name of ['specs', 'changes']) {
    if ((await metadata(join(path, name)))?.isDirectory()) return 'empty'
  }
  for (const name of ['config.yaml', 'config.yml']) {
    if ((await metadata(join(path, name)))?.isFile()) return 'empty'
  }
  return 'absent'
}

export default experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
    async probe({ root }) {
      try {
        if (!isAbsolute(root) || !(await lstat(root)).isDirectory()) return 'unavailable'
        const path = join(root, 'openspec')
        const before = await metadata(path)
        if (!before?.isDirectory()) return 'absent'
        const result = await inspectMarkers(path)
        const after = await metadata(path)
        return after?.isDirectory() && before.dev === after.dev && before.ino === after.ino
          ? result : 'unavailable'
      } catch {
        return 'unavailable'
      }
    },
  },
})
