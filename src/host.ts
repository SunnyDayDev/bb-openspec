import { experimental_defineHostEntry } from '@get-bb/plugin-sdk'
import { lstat } from 'node:fs/promises'
import { join } from 'node:path'
import { hostContract } from './host-contract.ts'

async function metadata(path: string) {
  try {
    return await lstat(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
    throw error
  }
}

export default experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
    async probe({ root }) {
      const path = join(root, 'openspec')
      for (const name of ['specs', 'changes']) {
        if ((await metadata(join(path, name)))?.isDirectory()) return 'empty'
      }
      for (const name of ['config.yaml', 'config.yml']) {
        if ((await metadata(join(path, name)))?.isFile()) return 'empty'
      }
      return 'absent'
    },
  },
})
