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

test('incomplete resources retain long translations and fall back per key with regional counts', () => {
  const long = '［仕様書を検索する 🧭］'.repeat(16)
  const text = messages('en-IN', new Map([['en', () => ({
    catalog: { search: long },
    review: { fields: { comment: long } },
  })]]))
  assert.equal(text.catalog.search, long)
  assert.equal(text.review.fields.comment, long)
  assert.equal(text.review.fields.quote, 'Quote')
  assert.equal(text.catalog.includeSpec('仕様 SHALL'), 'Include specification 仕様 SHALL in current session')
  assert.equal(text.specCount(1), '1 spec')
  assert.equal(text.specCount(123456), '1,23,456 specs')
  assert.equal(messages().catalog.search, 'Search specs')
})
