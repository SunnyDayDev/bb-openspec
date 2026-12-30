import assert from 'node:assert/strict'
import test, { after, afterEach } from 'node:test'
import { annotate, withComment } from '../src/annotation.ts'
import { JSDOM } from 'jsdom'
import { createElement as h, useState } from 'react'
import { Markdown } from '../src/markdown.ts'
import type { Annotation } from '../src/annotation.ts'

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

const dom = new JSDOM()
Object.assign(globalThis, { window: dom.window, document: dom.window.document })
const { render, act, cleanup, fireEvent } = await import('@testing-library/react')
const { installTestPluginRuntime } = await import('@get-bb/plugin-sdk/testing/app')
installTestPluginRuntime()
afterEach(cleanup)
after(() => dom.window.close())

function show(source: string, insert?: (note: Annotation) => Promise<boolean>) {
  const view = render(h(Markdown, { source, revision: 'v1', path: scope.path,
    review: { scope, copy: async () => true, insert } }))
  const article = view.getByRole('article')
  function click(name: string) {
    fireEvent.click(view.getByRole('button', { name }))
  }
  function prepare(start: Node, left = 0, end = start, right = end.textContent!.length) {
    document.getSelection()!.setBaseAndExtent(start, left, end, right)
    fireEvent(document, new window.Event('selectionchange'))
    click('Add to chat')
    fireEvent(document, new window.Event('selectionchange'))
  }
  function type(value: string) {
    fireEvent.input(view.getByRole('textbox'), { target: { value } })
  }
  return { ...view, article, click, prepare, type }
}

test('failed insertion retains the exact input and stable annotation for retry', async () => {
  const attempts: Annotation[] = []
  const view = show('# One\r\n😀', async note => {
    attempts.push(note)
    if (attempts.length === 1) throw Error('private')
    return attempts.length === 3
  })
  view.prepare(view.article.querySelector('p span')!.firstChild!)
  view.type('  check\nthis')
  for (let i = 0; i < 2; i++) {
    await act(async () => view.click('Add'))
    view.getByText('Could not add to chat. Try again.')
    assert.ok(!view.container.textContent?.includes('private'))
    assert.equal((view.getByRole('textbox') as HTMLTextAreaElement).value, '  check\nthis')
  }
  await act(async () => view.click('Add'))
  assert.ok(!view.queryByRole('textbox'))
  assert.equal(attempts.length, 3)
  for (const note of attempts) assert.deepEqual(note, {
    ...scope, ...passage, unique: true, id: attempts[0].id, comment: '  check\nthis',
  })
})

test('manage overlapping notes independently through find and formatted selections', () => {
  const view = show('# One\r\nThe **quick** fox')
  const paragraph = view.article.querySelector('p')!
  const marked = () => Array.from(paragraph.querySelectorAll('[data-review]'), el => el.textContent).join('')
  view.prepare(paragraph.firstChild!.firstChild!, 1, paragraph.querySelector('strong span')!.firstChild!, 4)
  view.type('First')
  view.click('Keep locally')
  assert.equal(marked(), 'he quic')
  view.click('Find in document')
  fireEvent.input(view.getByRole('searchbox'), { target: { value: 'quick f' } })
  const hits = paragraph.querySelectorAll('mark[aria-current]')
  view.prepare(hits[0].firstChild!, 2, hits[hits.length - 1].firstChild!)
  view.type('Second')
  view.click('Keep locally')
  assert.equal(marked(), 'he quick f')
  const segments = Array.from(paragraph.querySelectorAll<HTMLElement>('[data-review-ids]'),
    el => [el.textContent, el.dataset.reviewIds!.split(' ').length])
  assert.deepEqual(segments, [['he ', 1], ['qu', 1], ['ic', 2], ['k', 1], [' f', 1]])
  view.getByText('Unsent · 2')
  view.getByText('Second')
  view.click('Edit')
  view.type('Updated')
  view.click('Keep locally')
  view.getByText('Updated')
  view.click('Previous annotation')
  view.getByText('First')
  view.click('Delete')
  view.getByText('Updated')
  assert.equal(marked(), 'ick f')
  view.click('Delete')
  assert.equal(marked(), '')
  assert.equal(paragraph.textContent, 'The quick fox')
  assert.ok(paragraph.querySelector('mark[aria-current]'))
})

test('cancel and Escape restore the article without changing earlier comments', () => {
  const view = show('Try this')
  const start = () => view.prepare(view.article.querySelector('span')!.firstChild!)
  start()
  view.click('Cancel')
  assert.ok(!view.queryByRole('textbox'))
  assert.ok(document.activeElement === view.article)
  start()
  view.type('Keep this')
  view.click('Keep locally')
  view.click('Edit')
  view.type('Discard this')
  const field = view.getByRole('textbox')
  for (const modifier of [{ isComposing: true }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }]) {
    assert.ok(fireEvent.keyDown(field, { key: 'Escape', ...modifier }))
    assert.ok(document.activeElement === field)
    assert.equal((field as HTMLTextAreaElement).value, 'Discard this')
  }
  assert.ok(!fireEvent.keyDown(field, { key: 'Escape' }))
  view.getByText('Keep this')
  assert.ok(document.activeElement === view.article)
})

test('review across a fold highlights only visible text even after expansion', () => {
  const view = show('# One\r\nstart\r\n## Fold\r\nhidden\r\n# Two\r\nend')
  fireEvent.click(view.getByRole('heading', { name: 'Fold' }))
  view.prepare(view.getByText('start').firstChild!, 0, view.getByText('end').firstChild!)
  view.click('Expand all')
  const marked = () => Array.from(view.article.querySelectorAll('[data-review]'), el => el.textContent)
  assert.deepEqual(marked(), ['start', 'Fold', 'Two', 'end'])
  view.click('Keep locally')
  const first = view.getByText('start').getAttribute('data-review-ids')
  assert.ok(first)
  assert.equal(view.getByText('end').getAttribute('data-review-ids'), first)
  assert.equal(view.getByText('hidden').getAttribute('data-review-ids'), null)
  assert.deepEqual(marked(), ['start', 'Fold', 'Two', 'end'])
})

test('stale and blank selections cannot start a review, and a changed quote needs explicit outdated confirmation', () => {
  let calls = 0
  const review = { scope, memory: {}, copy: async () => true, insert: async () => { calls++; return true } }
  const doc = (revision: string, stale = false) => h(Markdown, { revision, stale, source: revision === 'v2' ? 'gone' : 'a b', review })
  const view = render(doc('v1', true))
  const span = view.getByText('a b').firstChild!
  const select = (left: number) => {
    document.getSelection()!.setBaseAndExtent(span, left, span, 2)
    fireEvent(document, new window.Event('selectionchange'))
  }
  select(0)
  assert.ok(!view.queryByRole('button', { name: 'Add to chat' }))
  view.rerender(doc('v1'))
  select(1)
  assert.ok(!view.queryByRole('button', { name: 'Add to chat' }))
  select(0)
  fireEvent.click(view.getByRole('button', { name: 'Add to chat' }))
  fireEvent.input(view.getByRole('textbox'), { target: { value: 'keep' } })
  view.rerender(doc('v2'))
  assert.equal((view.getByRole('textbox') as HTMLTextAreaElement).value, 'keep')
  assert.ok(!view.queryByRole('button', { name: 'Add' }))
  assert.ok(!view.getByRole('button', { name: 'Add outdated quote to Chat' }).hasAttribute('disabled'))
  assert.equal(calls, 0)
  assert.ok(!view.getByRole('article').querySelector('[data-review]'))
})

test('shift a unique formatted quote and retain the original coordinates in an open editor', async () => {
  const sent: Annotation[] = []
  const review = { scope, memory: {}, copy: async () => true,
    insert: async (note: Annotation) => { sent.push(note); return true } }
  const doc = (revision: string, source: string) => h(Markdown, { revision, source, review })
  const view = render(doc('old', 'Hello **world**'))
  const first = view.getByText('Hello').firstChild!
  const last = view.getByText('world').firstChild!
  document.getSelection()!.setBaseAndExtent(first, 0, last, 5)
  fireEvent(document, new window.Event('selectionchange'))
  fireEvent.click(view.getByRole('button', { name: 'Add to chat' }))
  view.rerender(doc('next', '# Topic\r\n😀 Hello **world**'))
  const marked = view.getByRole('article').querySelectorAll('[data-review]')
  assert.equal(Array.from(marked, node => node.textContent).join(''), 'Hello world')
  view.getByText(/Line 2, column 4/)
  await act(async () => { fireEvent.click(view.getByRole('button', { name: 'Add' })) })
  assert.equal(sent[0].start.line, 1)
  assert.deepEqual(sent[0].current, {
    path: scope.path, start: { offset: 12, line: 2, column: 4 }, end: { offset: 25, line: 2, column: 17 },
  })
})

test('cancelled or failed submission keeps highlights and offers recovery until BB restores the review', async () => {
  const { useSubmission } = await import('../src/submission.ts')
  const note = annotate(scope, { ...passage, start: { offset: 0, line: 1, column: 1 },
    end: { offset: 2, line: 1, column: 3 } })!
  const memory = {}
  const composer = { key: 'chat', isSubmitting: false, onSubmitted: () => () => {} }
  let live = [note]
  const added: Annotation[] = []
  function Viewer() {
    const submission = useSubmission(memory, composer, live)
    return h(Markdown, { revision: 'v1', source: note.quote, review: {
      scope, memory, copy: async () => true, pending: live, ...submission,
      insert: async entry => { added.push(entry); return true },
    } })
  }
  const view = render(h(Viewer))
  const marked = () => !!view.getByRole('article').querySelector('[data-review]')
  assert.ok(marked())
  composer.isSubmitting = true
  live = []
  view.rerender(h(Viewer))
  assert.ok(marked())
  assert.ok(!view.queryByRole('button', { name: 'Delete' }))
  composer.isSubmitting = false
  view.rerender(h(Viewer))
  assert.ok(marked())
  view.getByText(/Check chat before restoring/)
  live = [note]
  view.rerender(h(Viewer))
  view.getByText('Unsent · 1')
  assert.ok(!view.queryByText(/Check chat before restoring/))
  composer.isSubmitting = true
  view.rerender(h(Viewer))
  live = []
  composer.isSubmitting = false
  view.rerender(h(Viewer))
  fireEvent.click(view.getByRole('button', { name: 'Restore to draft…' }))
  await act(async () => { fireEvent.click(view.getByRole('button', { name: 'Add' })) })
  assert.equal(added[0].id, note.id)
  assert.ok(!marked())
})

test('local acceptance including queueing retires only the attempted reviews and allows queue return', async () => {
  const { useSubmission } = await import('../src/submission.ts')
  const { renderHook } = await import('@testing-library/react')
  const note = annotate(scope, passage)!
  const next = annotate(scope, passage)!
  const memory = {}
  let accepted: (() => void) | undefined
  const composer = {
    key: 'chat', isSubmitting: false,
    onSubmitted(listener: () => void) {
      accepted = listener
      return () => { accepted = undefined }
    },
  }
  let live = [note]
  const hook = renderHook(() => {
    const { recovering } = useSubmission(memory, composer, live)
    return [...live, ...recovering].map(entry => entry.id)
  })
  composer.isSubmitting = true
  hook.rerender()
  live = [next]
  hook.rerender()
  assert.deepEqual(hook.result.current, [next.id, note.id])
  act(() => { accepted?.() })
  composer.isSubmitting = false
  hook.rerender()
  assert.deepEqual(hook.result.current, [next.id])
  live = [note, next]
  hook.rerender()
  assert.deepEqual(hook.result.current, [note.id, next.id])
  hook.unmount()
  assert.ok(!accepted)
})

test('navigation isolates pending sends and ignores obsolete completion callbacks', async () => {
  const { useSubmission } = await import('../src/submission.ts')
  const { renderHook } = await import('@testing-library/react')
  const memory = {}
  const first = annotate(scope, passage)!
  const second = annotate(scope, passage)!
  const events: (() => void)[] = []
  function composer(key: string) {
    return { key, isSubmitting: true, onSubmitted(listener: () => void) {
      events.push(listener)
      return () => {}
    } }
  }
  const a = composer('first')
  const b = composer('second')
  let current = a
  let live = [first]
  const hook = renderHook(() => useSubmission(memory, current, live))
  current = b
  live = [second]
  hook.rerender()
  live = []
  hook.rerender()
  act(() => events[0]())
  assert.deepEqual(hook.result.current.recovering, [second])
  current = a
  a.isSubmitting = false
  hook.rerender()
  act(() => events[0]())
  assert.deepEqual(hook.result.current.recovering, [first])
  current = b
  hook.rerender()
  assert.deepEqual(hook.result.current.recovering, [second])
})

test('an unrelated successful send does not retire recovery from a previous failure', async () => {
  const { useSubmission } = await import('../src/submission.ts')
  const { renderHook } = await import('@testing-library/react')
  const note = annotate(scope, passage)!
  const memory = {}
  let accepted!: () => void
  const composer = { key: 'chat', isSubmitting: true, onSubmitted(listener: () => void) {
    accepted = listener
    return () => {}
  } }
  let live = [note]
  const hook = renderHook(() => useSubmission(memory, composer, live))
  live = []
  composer.isSubmitting = false
  hook.rerender()
  assert.deepEqual(hook.result.current.recovering, [note])
  live = [annotate(scope, passage)!]
  hook.rerender()
  act(() => accepted())
  assert.deepEqual(hook.result.current.recovering, [note])
})

test('warn about a second originally repeated quote even when the first note still matches', () => {
  const review = { scope, memory: {}, copy: async () => true }
  const doc = (revision: string, source: string) => h(Markdown, { revision, source, review })
  const view = render(doc('old', 'Unique\n\nSame\n\nSame'))
  const click = (name: string) => fireEvent.click(view.getByRole('button', { name }))
  for (const index of [0, 1]) {
    const node = view.getByRole('article').querySelectorAll('p')[index].querySelector('span')!.firstChild!
    document.getSelection()!.setBaseAndExtent(node, 0, node, node.textContent!.length)
    fireEvent(document, new window.Event('selectionchange'))
    click('Add to chat')
    click('Keep locally')
  }
  click('Previous annotation')
  view.rerender(doc('next', 'Unique\n\nSame'))
  const marks = view.getByRole('article').querySelectorAll('[data-review]')
  assert.deepEqual(Array.from(marks, node => node.textContent), ['Unique'])
  assert.ok(view.queryByText(/1 outdated/))
  click('Next annotation')
  view.getByText('Outdated · Original quote and location.')
})

test('keyboard preparation keeps the checked book and exact Unicode review through confirmation', async () => {
  const quote = '東京 👩🏽‍💻'
  const comment = '  Данные\ne\u0301?'
  const notes: Annotation[] = []
  const view = show(quote, async note => { notes.push(note); return true })
  const start = view.article.querySelector('p span')!.firstChild!
  view.article.focus()
  document.getSelection()!.setBaseAndExtent(start, 0, start, quote.length)
  fireEvent(document, new window.Event('selectionchange'))
  const prepare = view.getByRole('button', { name: 'Add to chat' })
  const path = prepare.querySelector('svg path')?.getAttribute('d')
  assert.ok(path)
  assert.ok(!fireEvent.keyDown(view.article, { key: 'Enter', altKey: true }))
  const field = view.getByRole('textbox')
  assert.ok(document.activeElement === field)
  view.type(comment)
  const confirm = view.getByRole('button', { name: 'Add' })
  assert.equal(confirm.querySelector('svg path')?.getAttribute('d'), path)
  assert.ok(confirm.parentElement?.classList.contains('flex-wrap'))
  for (const element of [field, confirm, view.getByRole('button', { name: 'Cancel' })]) {
    assert.match(element.className, /focus-visible:outline-2/)
  }
  await act(async () => confirm.click())
  assert.equal(notes[0].quote, quote)
  assert.equal(notes[0].comment, comment)
  assert.ok(document.activeElement === view.article)
})

test('selection menu floats beside the passage and disappears on clear', () => {
  const view = show('Selection')
  const text = view.article.querySelector('span')!.firstChild!
  document.getSelection()!.setBaseAndExtent(text, 0, text, 4)
  fireEvent(document, new window.Event('selectionchange'))
  const add = view.getByRole('button', { name: 'Add to chat' })
  const menu = add.closest('[data-review-popup]') as HTMLElement
  assert.equal(menu.style.position, 'fixed')
  assert.ok(menu.contains(view.getByRole('button', { name: 'Copy' })))
  document.getSelection()!.removeAllRanges()
  fireEvent(document, new window.Event('selectionchange'))
  assert.ok(!menu.isConnected)
})

test('editor follows final line, flips at edges and keeps input after losing anchor', t => {
  const { innerHeight, innerWidth } = window
  Object.assign(window, { innerHeight: 768, innerWidth: 1024 })
  t.after(() => { Object.assign(window, { innerHeight, innerWidth }) })
  const view = show('one\ntwo')
  view.prepare(view.article.querySelector('span')!.firstChild!, 0, view.article.querySelector('span:last-child')!.firstChild!)
  const field = view.getByRole('textbox') as HTMLTextAreaElement
  const box = field.closest<HTMLElement>('[data-review-popup]')!
  assert.ok(box)
  Object.defineProperties(box, { offsetWidth: { value: 300 }, offsetHeight: { value: 120 } })
  let top = 700
  const last = Array.from(view.article.querySelectorAll<HTMLElement>('[data-review]')).at(-1)!
  last.getClientRects = () => [{ left: 960, top, bottom: top + 20 }] as unknown as DOMRectList
  fireEvent.scroll(view.article)
  assert.equal(box.style.top, '574px')
  assert.equal(box.style.left, '716px')
  top = 40
  fireEvent.resize(window)
  assert.equal(box.style.top, '66px')
  view.type('Keep this')
  last.getClientRects = () => [] as unknown as DOMRectList
  fireEvent.scroll(view.article)
  assert.equal(field.value, 'Keep this')
})

test('Add accepts a quote immediately and omits whitespace-only comments', async () => {
  const notes: Annotation[] = []
  const view = show('Optional', async note => { notes.push(note); return true })
  for (const text of ['', ' \t ']) {
    view.prepare(view.article.querySelector('span')!.firstChild!)
    if (text) view.type(text)
    await act(async () => view.click('Add'))
  }
  assert.deepEqual(notes.map(n => [n.quote, n.comment]), [['Optional', undefined], ['Optional', undefined]])
})

test('desktop Enter confirms once and preserves touch, composition and modified keys', async () => {
  const view = show('Keyboard')
  view.prepare(view.article.querySelector('span')!.firstChild!)
  const field = view.getByRole('textbox')
  for (const flags of [{ isComposing: true }, { shiftKey: true }, { ctrlKey: true }]) {
    assert.ok(fireEvent.keyDown(field, { key: 'Enter', ...flags }))
  }
  Object.defineProperty(window, 'matchMedia', { value: () => ({ matches: true }), configurable: true })
  try {
    assert.ok(fireEvent.keyDown(field, { key: 'Enter' }))
  } finally { Reflect.deleteProperty(window, 'matchMedia') }
  assert.equal(fireEvent.keyDown(field, { key: 'Enter' }), false)
  view.getByText('Unsent · 1')
})

test('dictation holds confirmation until the editable transcript arrives', async () => {
  const { Editor } = await import('../src/review.ts')
  const note = annotate(scope, passage)!
  let saved: Annotation | undefined
  function Harness() {
    const [text, change] = useState('')
    return h(Editor, { draft: { note, text }, change, keep: item => { saved = item },
      finish() {}, blocked: false, insert: undefined,
      Voice: (props: import('@get-bb/plugin-sdk/app').ExperimentalVoiceInputTextareaProps) => h('button', { onClick() {
        props.onVoiceInputActiveChange?.(!props.value)
        props.onValueChange(props.value ? 'Edited transcript' : 'Recording')
      } }, 'Mic'),
    })
  }
  const view = render(h(Harness))
  const mic = () => fireEvent.click(view.getByText('Mic'))
  mic()
  assert.ok(view.getByText('Keep locally').hasAttribute('disabled'))
  mic()
  fireEvent.click(view.getByText('Keep locally'))
  assert.equal(saved?.comment, 'Edited transcript')
})

test('identical selections keep both identities at the same boundaries', () => {
  const view = show('passage')
  for (let i = 0; i < 2; i++) {
    view.prepare(view.article.querySelector('p span')!.firstChild!)
    view.click('Keep locally')
  }
  const ids = view.article.querySelector<HTMLElement>('[data-review-ids]')!.dataset.reviewIds!.split(' ')
  assert.equal(new Set(ids).size, 2)
})

test('hover and focus preview every covering review once without interrupting input', () => {
  const view = show('passage here')
  for (const comment of ['', 'Check']) {
    const node = view.article.querySelector('p span')!.firstChild!
    view.prepare(node, 0, node, 7)
    view.type(comment)
    view.click('Keep locally')
  }
  const span = view.article.querySelector<HTMLElement>('[data-review]')!
  fireEvent.pointerOver(span)
  const tip = view.getByRole('tooltip')
  assert.equal(tip.querySelectorAll('blockquote').length, 2)
  assert.deepEqual(Array.from(tip.children, child => child.children.length), [2, 3])
  assert.ok(tip.lastElementChild!.textContent!.includes('Check'))
  assert.ok(document.activeElement === view.article)
  fireEvent.pointerOut(span)
  fireEvent.pointerOver(span.nextElementSibling!)
  assert.ok(!view.queryByRole('tooltip'))
  act(() => span.focus())
  view.getByRole('tooltip')
  fireEvent.keyDown(span, { key: 'Escape' })
  assert.ok(!view.queryByRole('tooltip'))
  view.click('Edit')
  view.type('Writing')
  fireEvent.pointerOver(span)
  assert.ok(!view.queryByRole('tooltip'))
  assert.equal((view.getByRole('textbox') as HTMLTextAreaElement).value, 'Writing')
})

test('activate a local quote to add or clear feedback, then delete it', () => {
  const view = show('passage')
  const span = () => view.article.querySelector('[data-review]')!
  view.prepare(view.article.querySelector('p span')!.firstChild!)
  view.click('Keep locally')
  fireEvent.click(span())
  view.type('Check')
  view.click('Save')
  view.getByText('Unsent · 1')
  fireEvent.keyDown(span(), { key: 'Enter' })
  assert.equal((view.getByRole('textbox') as HTMLTextAreaElement).value, 'Check')
  view.type('')
  view.click('Save')
  assert.ok(!view.queryByText('Check'))
  fireEvent.click(span())
  view.click('Delete')
  assert.ok(!span())
  assert.ok(!view.queryByRole('textbox'))
})

test('overlap chooser cancels or edits and deletes only the chosen pending entry', async () => {
  const first = annotate(scope, passage)!
  const second = withComment(annotate(scope, passage)!, 'Second')
  const changes: [Annotation, Annotation?][] = []
  const view = render(h(Markdown, { source: '# One\r\n😀', revision: 'v1', path: scope.path, review: {
    scope, copy: async () => true, pending: [first, second],
    update: (note, next) => { changes.push([note, next]); return true },
  } }))
  const open = () => {
    fireEvent.click(view.getByRole('article').querySelector('[data-review]')!)
    const chooser = view.getByRole('group', { name: 'Choose review' })
    assert.ok(!view.queryByRole('textbox'))
    const buttons = chooser.querySelectorAll('button')
    assert.ok(document.activeElement === buttons[0])
    assert.match(buttons[1].textContent!, /Second/)
    return buttons
  }
  fireEvent.keyDown(open()[0], { key: 'Escape' })
  assert.equal(changes.length, 0)
  fireEvent.click(open()[1])
  fireEvent.input(view.getByRole('textbox'), { target: { value: '' } })
  await act(async () => fireEvent.click(view.getByRole('button', { name: 'Save' })))
  assert.deepEqual(changes[0], [second, withComment(second, '')])
  fireEvent.click(open()[0])
  fireEvent.click(view.getByRole('button', { name: 'Delete' }))
  assert.deepEqual(changes[1], [first, undefined])
})

test('drag, links, disclosures and find retain their own actions across marks', () => {
  const view = show('# Topic\nstart [link](#topic) end')
  const article = view.article
  const get = (s: string) => Array.from(article.querySelectorAll<HTMLElement>('[data-from]')).find(el => el.textContent === s)!
  view.prepare(get('Topic').firstChild!, 0, get(' end').firstChild!)
  view.click('Keep locally')
  const start = get('start ')
  document.getSelection()!.setBaseAndExtent(start.firstChild!, 1, start.firstChild!, 3)
  fireEvent.click(start)
  assert.ok(!view.queryByRole('textbox'))
  document.getSelection()!.removeAllRanges()
  fireEvent.click(get('link'))
  fireEvent.click(get('Topic'))
  assert.ok(!view.queryByRole('textbox'))
  assert.equal(article.querySelector('details')!.open, false)
  view.click('Find in document')
  fireEvent.input(view.getByRole('searchbox'), { target: { value: 'start' } })
  assert.equal(article.querySelector('details')!.open, true)
  assert.ok(!view.queryByRole('textbox'))
  const hit = article.querySelector('[aria-current]')!
  fireEvent.keyDown(hit, { key: 'Enter', ctrlKey: true })
  assert.ok(!view.queryByRole('textbox'))
  assert.ok(!fireEvent.keyDown(hit, { key: ' ' }))
  view.getByRole('textbox')
})
