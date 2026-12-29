import assert from 'node:assert/strict'
import test from 'node:test'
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
