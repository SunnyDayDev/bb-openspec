import assert from 'node:assert/strict'
import test from 'node:test'
import { messages } from '../src/messages.ts'

test('missing or malformed locales fall back to English and preserve document text', () => {
  const name = 'OpenSpec — SHALL 🧭 仕様 {name} $&'
  for (const locale of [undefined, 'fr-CA', 'not_a_locale']) {
    assert.equal(messages(locale).reviewDocument(name), 'Review ' + name)
  }
})

test('spec counts use plural forms and locale-aware number formatting', () => {
  const text = messages('en-US')
  assert.equal(text.specCount(0), '0 specs')
  assert.equal(text.specCount(1), '1 spec')
  assert.equal(text.specCount(1234), '1,234 specs')
})

test('dates and numbers honor the region of a supported language', () => {
  const text = messages('en-GB')
  const date = new Date(2026, 11, 29, 12)
  assert.equal(text.date(date), '29 Dec 2026')
  assert.equal(text.number(1234.5), '1,234.5')
})
