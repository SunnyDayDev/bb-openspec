import assert from 'node:assert/strict'
import test from 'node:test'
import { annotate, withComment } from '../src/annotation.ts'

const scope = { threadId: 't', environmentId: 'e', scopeId: 's', path: 'openspec/specs/a/spec.md' }
const passage = {
  quote: '😀', revision: 'v1', section: 'One',
  start: { offset: 7, line: 2, column: 1 }, end: { offset: 9, line: 2, column: 3 },
}

test('repeated passages have independent identities and stable source coordinates', () => {
  const first = annotate(scope, passage)!
  const second = annotate(scope, passage)!
  const other = annotate({ ...scope, path: 'openspec/changes/a/tasks.md' }, passage)!
  assert.equal(new Set([first.id, second.id, other.id]).size, 3)
  assert.equal(other.path, 'openspec/changes/a/tasks.md')
  const edit = withComment(first, '  Check\nthis')
  assert.deepEqual(edit, { ...scope, ...passage, id: first.id, comment: '  Check\nthis' })
  assert.equal(first.comment, undefined)
  assert.equal(withComment(edit, '  ').comment, undefined)
})

test('reject blank, empty, unscoped or unsupported annotations', () => {
  assert.ok(!annotate(scope, { ...passage, quote: ' \n' }))
  assert.ok(!annotate(scope, { ...passage, end: passage.start }))
  assert.ok(!annotate({ ...scope, path: '../spec.md' }, passage))
  assert.ok(!annotate({ ...scope, scopeId: '' }, passage))
  assert.ok(!annotate(scope, { ...passage, revision: '' }))
})
