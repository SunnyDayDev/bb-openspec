import type { Stats } from 'node:fs'
import { lstat } from 'node:fs/promises'

export async function metadata(path: string) {
  try {
    return await lstat(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
    throw error
  }
}

export async function sameDirectory(path: string, before: Stats) {
  const after = await metadata(path)
  return after?.isDirectory() && before.dev === after.dev && before.ino === after.ino
}
