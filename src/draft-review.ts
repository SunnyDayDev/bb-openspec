import type { ComposerDraftSnapshot } from '@get-bb/plugin-sdk/app'
import { z } from 'zod'
import type { Annotation, ReviewScope } from './annotation.ts'
import { parseMarker, reviewProvider } from './review-marker.ts'
import { messages } from './messages.ts'

export const reviewIcon = 'openspec-review'

export function marker(note: Annotation) {
  const { id, scopeId, revision, quote } = note
  const chars = Array.from(quote.trim().replace(/\s+/gu, ' '))
  const preview = chars.slice(0, 36).join('') + (chars.length > 36 ? '…' : '')
  return {
    kind: 'plugin' as const, pluginId: 'openspec', provider: reviewProvider.id, icon: reviewIcon,
    id: ['v1', id, scopeId, revision].join('.'), label: messages().review.label(preview),
    from: 0, to: 0,
  }
}

export function inline({ path, start, end, section, quote, comment, visible }: Annotation) {
  return ' ' + JSON.stringify({ path, start, end, section: section ?? undefined, quote, comment, visible })
}

const point = z.strictObject({ line: z.int().positive(), column: z.int().positive(), offset: z.int().nonnegative() })
const payload = z.strictObject({
  path: z.string(), start: point, end: point, quote: z.string().refine(value => !!value.trim()),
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

export function draftReviews(draft: ComposerDraftSnapshot, input: ReviewScope): Annotation[] {
  const { text, mentions } = draft
  const notes: Annotation[] = []
  for (const pill of mentions) {
    if (pill.kind !== 'plugin' || pill.pluginId !== 'openspec' || pill.provider !== reviewProvider.id) continue
    const info = parseMarker(pill.id)
    if (!info || info.scopeId !== input.scopeId) continue
    const newline = text.indexOf('\n', pill.to)
    const body = text.slice(pill.to, newline < 0 ? text.length : newline)
    const data = readPayload(body)
    if (!data || data.path !== input.path || data.start.offset >= data.end.offset) continue
    const note = { ...input, ...info, ...data, section: data.section ?? null }
    if (marker(note).label === pill.label && inline(note) === body) notes.push(note)
  }
  return notes
}
