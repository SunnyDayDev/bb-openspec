import { z } from 'zod'
import { messages } from './messages.ts'

const digest = z.string().regex(/^[a-f0-9]{64}$/)
const marker = z.tuple([z.literal('v1'), z.uuidv4(), digest, digest])
const labels = messages().review

export function parseMarker(value: string) {
  const result = marker.safeParse(value.split('.'))
  if (!result.success) return
  const [, id, scopeId, revision] = result.data
  return { id, scopeId, revision }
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
