import { classify } from './catalog.ts'
import { z } from 'zod'
import { messages } from './messages.ts'
import type { Annotation } from './annotation.ts'

export type Snapshot = Omit<Annotation, 'threadId' | 'environmentId'>

const point = z.strictObject({ line: z.int().positive(), column: z.int().positive(), offset: z.int().nonnegative() })
const path = z.string().refine(value => !!classify(value))
export const payload = z.strictObject({
  movedTo: path.optional(),
  outdated: z.literal(true).optional(),
  current: z.strictObject({ path, start: point, end: point }).optional(),
  path, start: point, end: point, quote: z.string().refine(value => !!value.trim()),
  section: z.string().optional(), comment: z.string().optional(),
  visible: z.array(z.strictObject({ start: z.int().nonnegative(), end: z.int().positive() })).optional(),
})

export function validRange({ start, end, visible }: Pick<Annotation, 'start' | 'end' | 'visible'>) {
  const length = end.offset - start.offset
  const lines = end.line - start.line
  if (length <= 0 || lines < 0 || start.offset < start.column + start.line - 2) return false
  if (visible) {
    if (visible.length < 2) return false
    // Each CRLF accounts for exactly one extra code unit in the original source.
    const before = start.offset - visible[0].start
    const within = end.offset - visible.at(-1)!.end - before
    if (before < 0 || before >= start.line || within < 0 || within > lines) return false
  }
  return lines === 0 ? length === end.column - start.column : length >= lines + end.column - 1
}


const digest = z.string().regex(/^[a-f0-9]{64}$/)
const snapshot = payload.extend({
  id: z.uuidv4(), scopeId: digest, revision: digest, fileId: digest.optional(),
  unique: z.literal(true).optional(), section: z.string().nullable(),
  comment: z.string().refine(value => !!value.trim()).optional(),
}).refine(note => validRange(note) &&
  (!note.movedTo || note.outdated) &&
  (!note.current || (!note.outdated && validRange(note.current))) &&
  (!note.visible || (!note.unique && note.visible.every((r, i, spans) =>
    r.start < r.end && (!i || r.start >= spans[i - 1].end)))))

const maxLength = 65536 - 'review:'.length
const invalid = messages().review.invalidMarker

export function encodeSnapshot(note: Snapshot) {
  const { threadId, environmentId, ...data } = note as Annotation
  const checked = snapshot.safeParse(data)
  if (!checked.success) throw Error(invalid)
  const json = JSON.stringify(checked.data)
  if (json.length > maxLength) throw Error(invalid)
  const bytes = new TextEncoder().encode(json)
  if (bytes.length > maxLength) throw Error(invalid)
  const id = 'v4.' + btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
  if (id.length > maxLength) throw Error(invalid)
  return id
}

export function decodeSnapshot(value: string): Snapshot | undefined {
  if (value.length > maxLength || !/^v4\.[A-Za-z0-9_-]+$/.test(value)) return
  try {
    const raw = atob(value.slice(3).replaceAll('-', '+').replaceAll('_', '/'))
    const bytes = Uint8Array.from(raw, c => c.charCodeAt(0))
    const result = snapshot.safeParse(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)))
    if (result.success && encodeSnapshot(result.data) === value) return result.data
  } catch {
    return undefined
  }
}
