import { createHash } from 'node:crypto'
import { z } from 'zod'
import type { BbPluginApi } from '@get-bb/plugin-sdk'
import { membership } from './activation.ts'
import type { Membership } from './session.ts'

const pageSize = 256
const digest = z.string().regex(/^[a-f0-9]{64}$/)
const replayPage = z.array(digest).length(pageSize)
const stored = membership.extend({
  pages: z.int().nonnegative().default(0),
  identities: z.record(z.string(), digest).optional(),
  recent: z.array(digest).max(pageSize).default([]),
})

type Scope = { threadId: string, scopeId: string }

function prefix(threadId: string) {
  return 'session/' + createHash('sha256').update(threadId).digest('hex') + '/'
}

export function sessionStore(kv: BbPluginApi['storage']['kv']) {
  function workspace({ threadId, scopeId }: Scope) {
    const key = prefix(threadId) + scopeId

    async function read() {
      const current = stored.optional().parse(await kv.get(key))
      if (current) return current
      // Earlier builds keyed one row by the opaque workspace alone.
      const legacy = 'session/' + scopeId
      const previous = stored.optional().parse(await kv.get(legacy))
      if (!previous) return
      await kv.set(key, previous)
      await kv.delete(legacy)
      return previous
    }

    async function filterReplay(candidates: Map<string, string[]>, recent: string[], pages: number) {
      for (const token of recent) candidates.delete(token)
      for (let page = pages - 1; page >= 0 && candidates.size; page--) {
        const tokens = replayPage.parse(await kv.get(key + '/' + page))
        for (const token of tokens) candidates.delete(token)
      }
    }

    async function save(session: Membership, recent: string[], pages: number) {
      // Publish page count last. A failed write leaves new pages invisible until retry.
      let offset = 0
      while (recent.length - offset > pageSize) {
        await kv.set(key + '/' + pages++, recent.slice(offset, offset + pageSize))
        offset += pageSize
      }
      await kv.set(key, { ...session.persisted(), pages, recent: recent.slice(offset) })
    }

    return { read, filterReplay, save }
  }

  async function retire(threadId: string) {
    for (const key of await kv.list(prefix(threadId))) await kv.delete(key)
  }

  return { workspace, retire }
}
