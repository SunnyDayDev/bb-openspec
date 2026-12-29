import { z } from 'zod'
import { messages } from './messages.ts'

const digest = z.string().regex(/^[a-f0-9]{64}$/)
const fields = [z.enum(['v1', 'v2']), z.uuidv4(), digest, digest] as const
const marker = z.union([z.tuple(fields), z.tuple([...fields, digest])])
const labels = messages().review

export function parseMarker(value: string) {
  const result = marker.safeParse(value.split('.'))
  if (!result.success) return
  const [version, id, scopeId, revision, fileId] = result.data
  return { id, scopeId, revision, fileId, ...version === 'v2' && { unique: true as const } }
}

// resolve receives no destination. Even a valid, copied ID conveys no read authority.
export const reviewProvider = {
  id: 'review',
  label: labels.provider,
  search: () => [],
  resolve(itemId: string) {
    if (!parseMarker(itemId)) throw Error(labels.invalidMarker)
    return { context: labels.markerContext }
  },
}
