import assert from 'node:assert/strict'
import test from 'node:test'
import { effectiveSettings } from '../src/preferences.ts'

test('first use and invalid stored records get independent global defaults', () => {
  for (const value of [undefined, null, [], 'invalid']) {
    assert.deepEqual(effectiveSettings(value), {
      defaultView: 'current',
      defaultSort: 'newest',
      attachOnAgentEdit: true,
      attachOnReview: true,
    })
  }
})

test('invalid keys recover independently without coercion or inherited values', () => {
  const values = Object.assign(Object.create({ attachOnReview: false }), {
    defaultView: 'all', defaultSort: 'invalid', attachOnAgentEdit: false, extra: true,
  })
  assert.deepEqual(effectiveSettings(values), {
    defaultView: 'all', defaultSort: 'newest', attachOnAgentEdit: false, attachOnReview: true,
  })
  assert.deepEqual(effectiveSettings({
    defaultView: 1, defaultSort: 'name', attachOnAgentEdit: 'false', attachOnReview: false,
  }), {
    defaultView: 'current', defaultSort: 'name', attachOnAgentEdit: true, attachOnReview: false,
  })
})

test('defaults can select any supported catalog order', () => {
  for (const defaultSort of ['newest', 'oldest', 'name', 'reverseName']) {
    assert.equal(effectiveSettings({ defaultSort }).defaultSort, defaultSort)
  }
})
