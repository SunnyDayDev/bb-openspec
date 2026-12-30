import type { ComposerDraftSnapshot, ComposerMention } from '@get-bb/plugin-sdk/app'
import { decodeSnapshot, encodeSnapshot, type Snapshot } from './snapshot.ts'
import { payload, validRange } from './snapshot.ts'
import { reviewPath, type Annotation, type ReviewScope } from './annotation.ts'
import { inline, readLine } from './review-line.ts'
import { markerId, parseMarker, reviewProvider } from './review-marker.ts'
import { messages } from './messages.ts'

const labels = messages().review
export const reviewIcon = 'openspec-review'

export function reviewLabel(note: Snapshot, portable = true) {
  const chars = Array.from(note.quote.trim().replace(/\s+/gu, ' '))
  const preview = chars.slice(0, 36).join('') + (chars.length > 36 ? '…' : '')
  return labels.label((portable && note.outdated ? labels.fields.outdated + ' · ' : '') + preview)
}

export function marker(note: Snapshot, portable = false) {
  return {
    kind: 'plugin' as const, pluginId: 'openspec', provider: reviewProvider.id, icon: reviewIcon,
    id: portable ? encodeSnapshot(note) : markerId(note), label: reviewLabel(note, portable),
    from: 0, to: 0,
  }
}

export function portableMarker(note: Snapshot) {
  return marker(note, true)
}

function legacyLine({ path, start, end, section, quote, comment, visible, current, outdated, movedTo }: Snapshot) {
  return ' ' + JSON.stringify({ path, start, end, section: section ?? undefined, quote, comment, visible, current, outdated, movedTo })
}

function readLegacy(text: string) {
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
    if (pill.id.startsWith('v4.')) {
      const value = decodeSnapshot(pill.id)
      if (!value || value.scopeId !== input.scopeId || !coversLabel(text, pill) || pill.label !== reviewLabel(value)) continue
      const note = { ...input, ...value }
      if ((fileId && fileId === note.fileId) || reviewPath(note) === input.path) notes.push(note)
      continue
    }
    const info = parseMarker(pill.id)
    if (!info || info.scopeId !== input.scopeId || !coversLabel(text, pill)) continue
    const newline = text.indexOf('\n', pill.to)
    const body = text.slice(pill.to, newline < 0 ? text.length : newline)
    const { offsets, ...identity } = info
    const data = offsets
      ? payload.safeParse({ ...readLine(body, offsets), ...offsets.visible && { visible: offsets.visible } }).data
      : readLegacy(body)
    if (!data || !validRange(data) || (data.current && !validRange(data.current))) continue
    const sameFile = fileId && fileId === info.fileId
    const note = { ...input, ...identity, ...data, section: data.section ?? null }
    if (!sameFile && reviewPath(note) !== input.path) continue
    if (note.path !== input.path && !note.fileId) continue
    const expected = marker(note)
    if (expected.label !== pill.label || (offsets && expected.id !== pill.id)) continue
    if ((offsets ? inline(note) : legacyLine(note)) === body) notes.push(note)
  }
  return notes
}

export function isLegacyMarker(m: ComposerMention) {
  return m.kind === 'plugin' && m.pluginId === 'openspec' && m.provider === reviewProvider.id &&
    /^v[123]\./.test(m.id) && !!parseMarker(m.id)
}

export function matchesReview(m: ComposerMention, id: string) {
  return m.kind === 'plugin' && m.pluginId === 'openspec' && m.provider === reviewProvider.id &&
    (decodeSnapshot(m.id) ?? parseMarker(m.id))?.id === id
}

export function rewrite(draft: ComposerDraftSnapshot, original: Snapshot, next?: Snapshot, mode: 'edit' | 'relocate' = 'edit') {
  const { text, mentions } = draft
  const matches = mentions.filter(m => matchesReview(m, original.id))
  const [pill] = matches
  if (matches.length !== 1 || pill.kind !== 'plugin' || !coversLabel(text, pill)) throw Error()
  const portable = pill.id.startsWith('v4.')
  const expected = marker(original, portable)
  const legacy = !portable && !pill.id.startsWith('v3.')
  const { id, scopeId, revision, fileId, unique } = original
  const legacyId = [unique ? 'v2' : 'v1', id, scopeId, revision, ...fileId ? [fileId] : []].join('.')
  if (pill.label !== expected.label || pill.id !== (legacy ? legacyId : expected.id)) throw Error()

  const body = portable ? '' : legacy ? legacyLine(original) : inline(original)
  const end = pill.to + body.length
  if (!portable && (!text.startsWith(body, pill.to) || (end !== text.length && text[end] !== '\n'))) throw Error()
  const to = !portable && !next && text[end] === '\n' ? end + 1 : end
  const compact = portable || mode === 'edit'
  const updated = next && marker(next, compact)
  const label = updated ? '@' + updated.label : ''
  const replacement = label + (next && !compact ? inline(next) : '')
  const delta = replacement.length - (to - pill.from)
  return {
    text: text.slice(0, pill.from) + replacement + text.slice(to),
    mentions: mentions.filter(m => updated || m !== pill).map(m => {
      if (m === pill && updated) return { ...updated, from: pill.from, to: pill.from + label.length }
      if (m.to <= pill.from) return m
      if (m.from < to) throw Error()
      return { ...m, from: m.from + delta, to: m.to + delta }
    }),
  }
}
