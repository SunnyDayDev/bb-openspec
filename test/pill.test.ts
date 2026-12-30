import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import { portableMarker } from '../src/draft-review.ts'
import { decodeSnapshot } from '../src/snapshot.ts'
import { importPills } from '../src/review-paste.ts'

const dom = new JSDOM()
Object.assign(globalThis, { window: dom.window, document: dom.window.document })
const { installTestPluginRuntime } = await import('@get-bb/plugin-sdk/testing/app')
installTestPluginRuntime()
const { experimental_promptMentionClipboardAttributes: attrs, experimental_readPromptMentionClipboard: read } =
  await import('@get-bb/plugin-sdk/app')

const note = {
  id: crypto.randomUUID(), scopeId: 'a'.repeat(64), revision: 'b'.repeat(64),
  path: 'openspec/specs/a/spec.md', quote: 'text', section: null,
  start: { line: 1, column: 1, offset: 0 }, end: { line: 1, column: 5, offset: 4 },
}
const item = portableMarker(note)
function chip(pill = item) {
  const el = document.createElement('span')
  el.dataset.promptMention = 'true'
  for (const [k,v] of Object.entries(attrs(pill, '@' + pill.label))) el.setAttribute(k, v)
  el.textContent = pill.label
  return el
}

test('mixed rich paste creates independent identities on each import', () => {
  const other = chip({ ...item, pluginId: 'other' })
  const html = other.outerHTML + ' text ' + chip().outerHTML + ' and ' + chip().outerHTML
  const ids = new Set<string>([note.id])
  for (let i = 0; i < 2; i++) {
    const box = document.createElement('div')
    box.innerHTML = importPills(html)!
    assert.equal(box.firstElementChild!.outerHTML, other.outerHTML)
    assert.equal(box.childNodes[1].textContent, ' text ')
    for (const el of Array.from(box.children).slice(1)) {
      const m = read(el)!.mention
      assert.ok(m.kind === 'plugin')
      const restored = decodeSnapshot(m.id)!
      assert.deepEqual(restored, { ...note, id: restored.id })
      ids.add(restored.id)
    }
  }
  assert.equal(ids.size, 5)
})

test('pasting text stays plain and broken snapshots cannot impersonate a quote', () => {
  assert.equal(importPills(item.label), undefined)
  assert.equal(importPills(chip({ ...item, pluginId: 'other' }).outerHTML), undefined)
  assert.throws(() => importPills(chip({ ...item, label: 'forged' }).outerHTML))
  assert.throws(() => importPills(chip({ ...item, id: 'v4.invalid' }).outerHTML))
})

test('foreign snapshots never project and changing the original leaves a restored copy intact', async () => {
  const { draftReviews, rewrite } = await import('../src/draft-review.ts')
  const template = document.createElement('template')
  template.innerHTML = importPills(chip().outerHTML)!
  const m = read(template.content.firstElementChild!)!.mention
  assert.ok(m.kind === 'plugin')
  const text = '@' + m.label
  const draft = { text, mentions: [{ ...m, from: 0, to: text.length }], attachments: [] }
  const scope = { ...note, threadId: 't', environmentId: 'e' }
  assert.deepEqual(draftReviews(draft, { ...scope, scopeId: 'd'.repeat(64) }), [])
  const original = { ...draft, mentions: [{ ...item, to: text.length }] }
  assert.equal(rewrite(original, note).text, '')
  const [copy] = draftReviews(structuredClone(draft), scope)
  assert.equal(copy.quote, 'text')
  assert.notEqual(copy.id, note.id)
  const updated = rewrite(draft, copy, { ...copy, comment: 'New' })
  assert.equal(draftReviews({ ...draft, ...updated }, scope)[0].comment, 'New')
  assert.equal(draftReviews(original, scope)[0].comment, undefined)
})

async function renderComposer(t: import('node:test').TestContext, initial = item, suffix = '') {
  const { renderSlot } = await import('@get-bb/plugin-sdk/testing/app')
  const { fireEvent } = await import('@testing-library/react')
  const { ReviewComposer } = await import('../src/review-composer.ts')
  const editor = document.createElement('div')
  editor.setAttribute('contenteditable', 'true')
  const own = chip(), other = chip({ ...item, pluginId: 'other' })
  editor.append(own, other)
  const { createElement: h } = await import('react')
  const slot = renderSlot({ component: () => h('div', { 'data-app-composer': '' },
    h('div', { ref: (el: HTMLDivElement | null) => { el?.append(editor) } }), h(ReviewComposer)) }, {}, {
    pluginId: 'openspec', composer: {
      scope: { kind: 'thread', threadId: 't', projectId: 'p', environmentId: 'e' },
      text: '@' + initial.label + suffix, mentions: [{ ...initial, to: initial.label.length + 1 }],
    },
  })
  t.after(() => { slot.lifecycle.unmount() })
  return { slot, own, other, fireEvent }
}

test('hover on a draft pill shows a quote-only preview and ignores other plugins', async t => {
  const { slot, own, other, fireEvent } = await renderComposer(t)
  fireEvent.pointerOver(own)
  const tip = slot.getByRole('tooltip')
  assert.match(tip.textContent!, /text/)
  assert.match(tip.textContent!, /spec.md/)
  assert.doesNotMatch(tip.textContent!, /comment/i)
  fireEvent.pointerOver(other)
  assert.ok(!slot.queryByRole('tooltip'))
  const keyboard = slot.getByRole('button', { name: /Edit/ })
  fireEvent.focus(keyboard)
  slot.getByRole('tooltip')
  fireEvent.blur(keyboard)
  assert.ok(!slot.queryByRole('tooltip'))
})

test('activate one pill without the viewer, edit, clear, cancel and delete', async t => {
  const { slot, own, other, fireEvent } = await renderComposer(t)
  const { act } = await import('@testing-library/react')
  const { composer } = slot.inspection
  fireEvent.click(other)
  assert.ok(!slot.queryByRole('textbox'))
  for (const text of ['Draft', '']) {
    fireEvent.click(own)
    const field = slot.getByRole('textbox', { name: 'Comment (optional)' })
    fireEvent.input(field, { target: { value: text } })
    await act(async () => { fireEvent.click(slot.getByText('Save')) })
    const m = composer.draft.mentions[0]
    assert.ok(m.kind === 'plugin')
    assert.equal(decodeSnapshot(m.id)?.comment, text || undefined)
    own.replaceChildren()
    const updated = chip({ ...item, id: m.id })
    for (const attr of Array.from(updated.attributes)) own.setAttribute(attr.name, attr.value)
  }
  fireEvent.click(own)
  fireEvent.click(slot.getByText('Cancel'))
  assert.equal(composer.draft.mentions.length, 1)
  fireEvent.click(own)
  fireEvent.click(slot.getByText('Delete'))
  assert.equal(composer.text, '')
})

test('draft interactions survive a BB editor remount and detach on cleanup', async t => {
  const { slot, own, fireEvent } = await renderComposer(t)
  const editor = own.parentElement!
  const fresh = editor.cloneNode(true) as HTMLElement
  editor.replaceWith(fresh)
  fireEvent.pointerOver(fresh.firstElementChild!)
  slot.getByRole('tooltip')
  fireEvent.click(fresh.firstElementChild!)
  slot.getByText('Save')
})

test('deleting a legacy marker alone warns while the body remains sendable', async t => {
  const { marker } = await import('../src/draft-review.ts')
  const { inline } = await import('../src/review-line.ts')
  const body = inline(note)
  const { slot } = await renderComposer(t, marker(note), body)
  await slot.behavior.setComposerText(body)
  assert.match(slot.getByRole('status').textContent!, /plain text/)
  assert.equal(slot.inspection.composer.text, body)
  await slot.behavior.setComposerText('')
  assert.ok(!slot.queryByRole('status'))
})
