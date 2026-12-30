import { z } from 'zod'
import type { Annotation } from './annotation.ts'
import { decodeSnapshot } from './snapshot.ts'
import { inline, type Offsets } from './review-line.ts'
import { messages } from './messages.ts'

const digest = z.string().regex(/^[a-f0-9]{64}$/)
const fields = [z.enum(['v1', 'v2']), z.uuidv4(), digest, digest] as const
const marker = z.union([z.tuple(fields), z.tuple([...fields, digest])])
const labels = messages().review

function encode({ start, end }: Offsets) {
  return start + '-' + end
}

function range({ start, end }: Pick<Annotation, 'start' | 'end'>) {
  return encode({ start: start.offset, end: end.offset })
}

export function markerId(note: Omit<Annotation, 'threadId' | 'environmentId'>) {
  return ['v3', note.id, note.scopeId, note.revision, note.fileId ?? '-', note.unique ? '1' : '0',
    range(note), note.current ? range(note.current) : '-', ...(note.visible ?? []).map(encode)].join('.')
}

function decode(value: string) {
  if (!/^(0|[1-9]\d*)-[1-9]\d*$/.test(value)) return
  const [start, end] = value.split('-').map(Number)
  if (Number.isSafeInteger(end) && start < end) return { start, end }
}

const header = z.tuple([z.literal('v3'), z.uuidv4(), digest, digest, z.union([digest, z.literal('-')]), z.enum(['0', '1'])])

export function parseMarker(value: string) {
  if (value.startsWith('v3.')) {
    const parts = value.split('.')
    const result = header.safeParse(parts.slice(0, 6))
    if (!result.success || parts.length < 8) return
    const [, id, scopeId, revision, file, unique] = result.data
    const original = decode(parts[6])
    const current = decode(parts[7])
    if (!original || (!current && parts[7] !== '-')) return
    const visible: Offsets[] = []
    for (const part of parts.slice(8)) {
      const span = decode(part)
      if (!span || span.start < (visible.at(-1)?.end ?? 0) || span.end > original.end) return
      visible.push(span)
    }
    if (visible.length && (unique === '1' || visible.length < 2 || visible[0].start > original.start ||
        visible.at(-1)!.end - visible[0].start > original.end - original.start)) return
    return {
      id, scopeId, revision, fileId: file === '-' ? undefined : file, ...unique === '1' && { unique: true as const },
      offsets: { ...original, ...current && { current }, ...visible.length && { visible } },
    }
  }
  const result = marker.safeParse(value.split('.'))
  if (!result.success) return
  const [version, id, scopeId, revision, fileId] = result.data
  return { id, scopeId, revision, fileId, offsets: undefined, ...version === 'v2' && { unique: true as const } }
}

// resolve receives no destination. Even a valid, copied ID conveys no read authority.
export const reviewProvider = {
  id: 'review',
  label: labels.provider,
  search: () => [],
  resolve(itemId: string) {
    const snapshot = decodeSnapshot(itemId)
    if (snapshot) return { context: labels.provider + ':' + inline(snapshot) }
    if (!parseMarker(itemId)) throw Error(labels.invalidMarker)
    return { context: labels.markerContext }
  },
}
