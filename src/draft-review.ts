import type { ComposerDraftSnapshot, ComposerMention } from '@get-bb/plugin-sdk/app'
import { z } from 'zod'
import { classify } from './catalog.ts'
import { reviewPath, type Annotation, type ReviewScope } from './annotation.ts'
import { parseMarker, reviewProvider } from './review-marker.ts'
import { messages } from './messages.ts'

const labels = messages().review
export const reviewIcon = 'openspec-review'

export function marker(note: Annotation) {
  const { id, scopeId, revision, quote } = note
  const chars = Array.from(quote.trim().replace(/\s+/gu, ' '))
  const preview = chars.slice(0, 36).join('') + (chars.length > 36 ? '…' : '')
  return {
    kind: 'plugin' as const, pluginId: 'openspec', provider: reviewProvider.id, icon: reviewIcon,
    id: [note.unique ? 'v2' : 'v1', id, scopeId, revision, ...note.fileId ? [note.fileId] : []].join('.'), label: labels.label(preview),
    from: 0, to: 0,
  }
}

export function inline({ path, start, end, section, quote, comment, visible, current, outdated, movedTo }: Annotation) {
  return ' ' + JSON.stringify({ path, start, end, section: section ?? undefined, quote, comment, visible, current, outdated, movedTo })
}

const point = z.strictObject({ line: z.int().positive(), column: z.int().positive(), offset: z.int().nonnegative() })
const path = z.string().refine(value => !!classify(value))
const payload = z.strictObject({
  movedTo: path.optional(),
  outdated: z.literal(true).optional(),
  current: z.strictObject({ path, start: point, end: point }).optional(),
  path, start: point, end: point, quote: z.string().refine(value => !!value.trim()),
  section: z.string().optional(), comment: z.string().optional(),
  visible: z.array(z.strictObject({ start: z.int().nonnegative(), end: z.int().positive() })).optional(),
})

function readPayload(text: string) {
  try {
    return payload.safeParse(JSON.parse(text)).data
  } catch {
    return undefined
  }
}

// BB serializes plugin pills as @label. Reject ranges claiming other draft text.
function coversLabel(text: string, pill: ComposerMention) {
  return pill.from >= 0 && pill.to <= text.length && text.slice(pill.from, pill.to) === '@' + pill.label
}

export function draftReviews(draft: ComposerDraftSnapshot, input: ReviewScope, fileId?: string): Annotation[] {
  const { text, mentions } = draft
  const notes: Annotation[] = []
  for (const pill of mentions) {
    if (pill.kind !== 'plugin' || pill.pluginId !== 'openspec' || pill.provider !== reviewProvider.id) continue
    const info = parseMarker(pill.id)
    if (!info || info.scopeId !== input.scopeId || !coversLabel(text, pill)) continue
    const newline = text.indexOf('\n', pill.to)
    const body = text.slice(pill.to, newline < 0 ? text.length : newline)
    const data = readPayload(body)
    if (!data || data.start.offset >= data.end.offset) continue
    const sameFile = fileId && fileId === info.fileId
    const note = { ...input, ...info, ...data, section: data.section ?? null }
    if (!sameFile && reviewPath(note) !== input.path) continue
    if (note.path !== input.path && !note.fileId) continue
    if (marker(note).label === pill.label && inline(note) === body) notes.push(note)
  }
  return notes
}

export function rewrite(draft: ComposerDraftSnapshot, original: Annotation, next?: Annotation) {
  const { text, mentions } = draft
  const expected = marker(original)
  const matches = mentions.filter(m => m.kind === 'plugin' && m.pluginId === expected.pluginId &&
    m.provider === expected.provider && m.id === expected.id)
  const [pill] = matches
  if (matches.length !== 1 || pill.label !== expected.label || !coversLabel(text, pill)) throw Error()
  const from = next ? pill.to : pill.from
  const body = inline(original)
  const end = pill.to + body.length
  if (!text.startsWith(body, pill.to) || (end !== text.length && text[end] !== '\n')) throw Error()
  const to = !next && text[end] === '\n' ? end + 1 : end
  const replacement = next ? inline(next) : ''
  const delta = replacement.length - (to - from)
  return {
    text: text.slice(0, from) + replacement + text.slice(to),
    mentions: mentions.filter(m => next || m !== pill).map(m => {
      if (m.to <= from) return m
      if (m.from < to) throw Error()
      return { ...m, from: m.from + delta, to: m.to + delta }
    }),
  }
}
