import assert from 'node:assert/strict'
import test from 'node:test'
import * as snapshots from '../src/snapshot.ts'
import { parseMarker, reviewProvider } from '../src/review-marker.ts'
import { draftReviews, marker, rewrite } from '../src/draft-review.ts'
import { inline, readLine } from '../src/review-line.ts'

const scope = { threadId: 't', environmentId: 'e', scopeId: 'a'.repeat(64), path: 'openspec/specs/a/spec.md' }
const note = {
  ...scope, id: crypto.randomUUID(), revision: 'b'.repeat(64), section: null,
  start: { line: 2, column: 1, offset: 4 }, end: { line: 2, column: 5, offset: 8 },
  quote: 'word',
}

test('readable review line preserves literal fields without exposing offsets', () => {
  assert.equal(inline(note), ' "openspec/specs/a/spec.md" 2:1–2:5 · Quote: "word"')
})

test('recover spaces, escapes, Unicode and literal labels within one review line', () => {
  const literal = {
    ...note, path: 'openspec/specs/"a · b"/spec.md', section: '  Topic\n😀',
    quote: ' word word · Comment: "hi"\t\\n\r\n\u2028😀 ', comment: '   · Quote: "x"\n\\  ',
  }
  const line = inline(literal)
  assert.doesNotMatch(line, /[\r\n\u2028\u2029]/)
  assert.deepEqual({ ...note, ...readLine(line, { start: 4, end: 8 }) }, literal)
})

test('distinguish relocated and outdated quotes without losing the original location', () => {
  const path = 'openspec/specs/new/spec.md'
  const current = { path, start: { line: 3, column: 1, offset: 7 }, end: { line: 3, column: 5, offset: 11 } }
  const offsets = { start: 4, end: 8 }
  const moved = inline({ ...note, current })
  assert.equal(moved, ' "openspec/specs/a/spec.md" 2:1–2:5 · Current: "openspec/specs/new/spec.md" 3:1–3:5 · Quote: "word"')
  assert.deepEqual(readLine(moved, { ...offsets, current: { start: 7, end: 11 } })?.current, current)
  assert.equal(readLine(moved, offsets), undefined)
  const stale = inline({ ...note, outdated: true, movedTo: path })
  assert.equal(stale, ' Outdated · "openspec/specs/a/spec.md" 2:1–2:5 · Moved to: "openspec/specs/new/spec.md" · Quote: "word"')
  assert.equal(readLine(stale, offsets)?.outdated, true)
  assert.equal(readLine(stale, offsets)?.movedTo, path)
})

test('copied markers validate offset metadata without disclosing any feedback', () => {
  const prefix = ['v3', note.id, note.scopeId, note.revision, '-', '0'].join('.') + '.'
  const id = prefix + '4-8.-.4-5.7-8'
  assert.deepEqual(reviewProvider.resolve(id), { context: 'OpenSpec marker. Review content is visible in the message.' })
  assert.deepEqual(parseMarker(id)?.offsets, {
    start: 4, end: 8, visible: [{ start: 4, end: 5 }, { start: 7, end: 8 }],
  })
  for (const suffix of ['4-8', '8-4.-', '4-8.3-3', '4-8.-.4-6.5-8', '4-8.-.4-9', '4-9007199254740992.-', '4-8.-.private']) {
    assert.throws(() => reviewProvider.resolve(prefix + suffix), /^Error: Invalid OpenSpec review marker\.$/)
  }
})

function entry(input: Parameters<typeof marker>[0], from = 0) {
  const pill = marker(input)
  const label = '@' + pill.label
  return { text: label + inline(input) + '\n', pill: { ...pill, from, to: from + label.length } }
}

test('incomplete or reversed ranges and invalid offsets cannot claim draft text', () => {
  // The range token can also occur inside a valid UUID.
  const { text, pill } = entry({ ...note, id: '00000004-8000-4000-8000-000000000000' })
  for (const body of [text.slice(0, -2), text.replace('2:5', '2:1'), text.replace('2:5', '1:8')]) {
    assert.equal(draftReviews({ text: body, mentions: [pill], attachments: [] }, scope).length, 0)
  }
  const invalid = { ...pill, id: pill.id.replace('.4-8.', '.8-4.') }
  assert.equal(draftReviews({ text, mentions: [invalid], attachments: [] }, scope).length, 0)
})

test('edit legacy v1 and v2 reviews alongside a second occurrence and delete either independently', () => {
  for (const version of ['v1', 'v2']) {
    const fileId = 'c'.repeat(64)
    const old = {
      ...entry(note).pill,
      id: [version, note.id, note.scopeId, note.revision, fileId].join('.'),
    }
    const original = '@OpenSpec · word {"path":"openspec/specs/a/spec.md","start":{"line":2,"column":1,"offset":4},' +
      '"end":{"line":2,"column":5,"offset":8},"quote":"word","comment":"Earlier"}\n'
    const second = entry({
      ...note, id: crypto.randomUUID(), start: { ...note.start, column: 6, offset: 9 },
      end: { ...note.end, column: 10, offset: 13 }, comment: '  😀\t · Quote: "word"\nword  ',
    }, original.length)
    const draft = { text: original + second.text, mentions: [old, second.pill], attachments: [] }
    assert.deepEqual(draftReviews(draft, { ...scope, scopeId: 'd'.repeat(64) }), [])
    const [first, other] = draftReviews(draft, scope)
    assert.equal(first.unique, version === 'v2' ? true : undefined)
    assert.equal(first.fileId, fileId)
    assert.equal(first.comment, 'Earlier')
    assert.equal(other.start.offset, 9)
    assert.equal(rewrite(draft, other).text, original)
    assert.equal(rewrite(draft, first).text, second.text)
    const updated = { ...draft, ...rewrite(draft, first, { ...first, comment: 'New 🐝' }) }
    assert.equal(updated.text, '@OpenSpec · word\n' + second.text)
    assert.equal(updated.mentions[0].kind === 'plugin' && updated.mentions[0].id.startsWith('v4.'), true)
    assert.equal(updated.mentions[1].from, '@OpenSpec · word\n'.length)
    assert.deepEqual(draftReviews(updated, scope), [{ ...first, comment: 'New 🐝' }, other])
    const duplicate = { ...second.pill, id: marker(note).id }
    assert.throws(() => rewrite({ ...draft, mentions: [old, duplicate] }, first))
  }
})

test('folded selections keep normalized spans across CRLF and reject unrelated highlights', () => {
  const folded = {
    ...note, quote: 'one\ntwo', end: { line: 4, column: 4, offset: 19 },
    visible: [{ start: 3, end: 6 }, { start: 13, end: 16 }],
  }
  const { text, pill } = entry(folded)
  const draft = { text, mentions: [pill], attachments: [] }
  const [restored] = draftReviews(draft, scope)
  assert.deepEqual(restored.visible, folded.visible)
  assert.equal(restored.quote, folded.quote)
  const shifted = { ...pill, id: pill.id.replace('3-6.13-16', '0-3.10-13') }
  assert.deepEqual(draftReviews({ ...draft, mentions: [shifted] }, scope), [])
})

test('portable snapshot retains review context without private workspace keys', () => {
  const { threadId, environmentId, ...source } = note
  const review = { ...source, section: 'Sync', quote: '𝛂\nX', comment: '  Test · "\t\n✨ ',
    visible: [{ start: 4, end: 6 }, { start: 7, end: 8 }] }
  assert.deepEqual(snapshots.decodeSnapshot(snapshots.encodeSnapshot({ ...note, ...review })), review)
})

test('portable snapshot preserves current and outdated locations', () => {
  const { threadId, environmentId, ...source } = note
  const path = 'openspec/specs/new/spec.md'
  for (const review of [{ ...source, outdated: true as const, movedTo: path },
      { ...source, current: { path, start: note.start, end: note.end } }]) {
    assert.deepEqual(snapshots.decodeSnapshot(snapshots.encodeSnapshot(review)), review)
  }
})

test('reject unsafe portable snapshots without revealing content', () => {
  const id = snapshots.encodeSnapshot(note)
  assert.equal(snapshots.decodeSnapshot('v5.' + id.slice(3)), undefined)
  for (const change of [{ quote: ' ' }, { path: '../secret' }, { comment: 'x'.repeat(50000) },
    { visible: [{ start: 4, end: 7 }, { start: 5, end: 8 }] }, { end: note.start },
    { current: { path: note.path, start: note.start, end: note.end }, outdated: true as const }]) {
    assert.throws(() => snapshots.encodeSnapshot({ ...note, ...change }), /^Error: Invalid OpenSpec review marker\.$/)
  }
})

test('legacy relocation retains a visible line until explicit Save', () => {
  const { text, pill } = entry(note)
  const draft = { text, mentions: [pill], attachments: [] }
  const old = { ...note, outdated: true as const }
  const relocated = { ...draft, ...rewrite(draft, note, old, 'relocate') }
  assert.match(relocated.text, /Outdated.*Quote: "word"/)
  assert.equal(draftReviews(relocated, scope)[0].outdated, true)
  const compact = { ...draft, ...rewrite(relocated, old, { ...old, comment: 'Check' }) }
  assert.equal(compact.text, '@OpenSpec · Outdated · word\n')
  assert.equal(draftReviews(compact, scope)[0].comment, 'Check')
})
