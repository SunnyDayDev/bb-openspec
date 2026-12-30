import { locateSelection, sourceMap } from '../src/selection.ts'
import { MarkdownParser } from '@lezer/markdown'
import assert from 'node:assert/strict'
import test, { after, afterEach } from 'node:test'
import { JSDOM } from 'jsdom'
import { createElement } from 'react'
import { Markdown } from '../src/markdown.ts'

const dom = new JSDOM()
Object.assign(globalThis, { window: dom.window, document: dom.window.document })
const { cleanup, fireEvent, render } = await import('@testing-library/react')
const { installTestPluginRuntime } = await import('@get-bb/plugin-sdk/testing/app')
installTestPluginRuntime()
afterEach(cleanup)
after(() => dom.window.close())

function show(source: string) {
  return render(createElement(Markdown, { source, revision: 'v1' }))
}

test('render selectable Markdown structures and inert task states', () => {
  const view = show([
    '# 世界 😀', '', '## Details', '', '3. *one* **two** ~~old~~', '4. `inline`', '',
    '- [X] complete', '- [ ] pending', '', '| Key | Value |', '| --- | --- |', '| abc | **def** |',
    '', '```ts', 'x < y', 'a + b', '```',
  ].join('\r\n'))
  view.getByRole('heading', { name: '世界 😀', level: 1 })
  view.getByRole('heading', { name: 'Details', level: 2 })
  assert.equal(view.getAllByRole('listitem').length, 4)
  assert.equal(view.container.querySelector('ol')?.start, 3)
  assert.equal(view.container.querySelector('em')?.textContent, 'one')
  assert.equal(view.container.querySelector('del')?.textContent, 'old')
  assert.equal(view.container.querySelector('code')?.textContent, 'inline')
  const boxes = view.getAllByRole('checkbox') as HTMLInputElement[]
  assert.deepEqual(boxes.map(box => [box.checked, box.disabled]), [[true, true], [false, true]])
  view.getByRole('columnheader', { name: 'Key' })
  assert.equal(view.container.querySelector('td strong')?.textContent, 'def')
  assert.equal(view.container.querySelector('pre code')?.textContent, 'x < y\na + b')
})

test('HTML, image sources, script links and unfamiliar syntax stay inert', t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected outbound request'))
  const view = show([
    '<script>danger()</script>', '', '<img src="https://invalid.test/">', '',
    '![alt](https://invalid.test/x) [**label**](javascript:danger())', '',
    '<https://invalid.test> and \\*plain*', '', ':::unusual',
  ].join('\n'))
  assert.ok(!view.container.querySelector('script,img,a,iframe,style,[src],[href],[contenteditable]'))
  view.getByText('<script>danger()</script>')
  view.getByText('alt')
  assert.equal(view.container.querySelector('strong')?.textContent, 'label')
  view.getByText(':::unusual')
  assert.doesNotMatch(view.container.textContent!, /javascript:/)
  assert.equal(fetch.mock.callCount(), 0)
})

test('parser failure falls back to readable literal text', t => {
  t.mock.method(MarkdownParser.prototype, 'parse', () => { throw new Error('private') })
  const raw = '# still readable\n<img src="x">'
  const view = show(raw)
  assert.equal(view.container.querySelector('pre')?.textContent, raw)
  assert.ok(!view.container.querySelector('img'))
})

function select(article: HTMLElement, source: string, start: Node, from: number, end = start, to = from + 4) {
  const range = document.createRange()
  range.setStart(start, from)
  range.setEnd(end, to)
  return locateSelection(article, range, sourceMap(source, 'v1'))
}

test('repeated text maps to the selected occurrence in each structure', () => {
  const lines = [
    '# First', 'word', '', '## Second *part*', '', '- word **word**', '',
    '| Title |', '| --- |', '| word |', '', '```', 'word word', '```',
  ]
  const source = lines.join('\n')
  const article = show(source).getByRole('article')
  for (const [selector, offset, line, column] of [
    ['li strong span', 0, 6, 10], ['td span', 0, 10, 3], ['pre span', 5, 13, 6],
  ] as const) {
    const start = article.querySelector(selector)!.firstChild!
    const index = lines.slice(0, line - 1).join('\n').length + column
    assert.deepEqual(select(article, source, start, offset), {
      quote: 'word', section: 'Second part', revision: 'v1',
      start: { line, column, offset: index }, end: { line, column: column + 4, offset: index + 4 },
    })
  }
})

test('partial Unicode selections cross formatting, lines and blocks with original CRLF offsets', () => {
  const source = '😀 **北極** end\r\nnext\r\n\r\n- `café` 😀 ok'
  const article = show(source).getByRole('article')
  const start = article.querySelector('strong span')!.firstChild!
  const last = article.querySelector('li p')!.lastChild!.firstChild!
  const selected = select(article, source, start, 1, last, 3)
  assert.deepEqual(selected, {
    quote: '極 end\nnext\ncafé 😀', section: null, revision: 'v1',
    start: { line: 1, column: 7, offset: 6 },
    end: { line: 4, column: 12, offset: source.indexOf(' ok') },
  })
  assert.equal(source.slice(selected!.start.offset, selected!.end.offset), '極** end\r\nnext\r\n\r\n- `café` 😀')
})

test('reject cross-document, collapsed and altered DOM ranges without substituting a match', () => {
  const source = 'same **same**'
  const first = show(source).container.querySelector('article')!
  const other = show(source).container.querySelector('article')!
  const start = first.querySelector('span')!.firstChild!
  const end = other.querySelector('span')!.firstChild!
  assert.equal(select(first, source, start, 0, end, 2), undefined)
  assert.equal(select(first, source, start, 1, start, 1), undefined)
  const bold = first.querySelector('strong span')!
  bold.removeAttribute('data-from')
  assert.equal(select(first, source, bold.firstChild!, 0), undefined)
  start.textContent = 'tame '
  assert.equal(select(first, source, start, 0), undefined)
})

test('show live coordinates for a backward selection and clear on revision change', () => {
  const view = show('intro\r\n\r\n**😀 hi**')
  const bold = view.getByText('😀 hi').firstChild!
  const selection = document.getSelection()!
  selection.setBaseAndExtent(bold, 5, bold, 0)
  fireEvent(document, new window.Event('selectionchange'))
  assert.equal(view.getByRole('status').textContent, 'Line 3, column 3 – line 3, column 8')
  view.rerender(createElement(Markdown, { source: 'other', revision: 'v2' }))
  assert.ok(!view.queryByRole('status'))
})

test('empty table cells keep each value under its original heading', () => {
  const source = '| A | B | C |\n|---|---|---|\n| | **two** | |\n| one || three |'
  const article = show(source).getByRole('article')
  const rows = Array.from(article.querySelectorAll('tbody tr'))
  assert.deepEqual(rows.map(row => Array.from(row.children, cell => cell.textContent)),
    [['', 'two', ''], ['one', '', 'three']])
  const selected = select(article, source, rows[1], 0, rows[1], 3)
  assert.equal(selected?.quote, 'one\t\tthree')
  assert.equal(selected?.end.column, 15)
})

test('group and select across nested scenarios', () => {
  const source = [
    '### Requirement: Read *text*', 'Intro', '#### Scenario: First', 'repeat',
    '#### Scenario: Second', '**repeat**', '### Requirement: Next', 'End',
  ].join('\r\n')
  const view = show(source)
  const article = view.getByRole('article')
  const group = view.getByRole('group', { name: /Requirement: Read/ })
  const label = document.getElementById(group.getAttribute('aria-labelledby')!)
  assert.ok(label === group.querySelector('h3'))
  assert.equal(label?.textContent, 'Requirement: Read text')
  const first = view.getByRole('group', { name: 'Scenario: First' })
  const second = view.getByRole('group', { name: 'Scenario: Second' })
  assert.ok(first.parentElement === group)
  assert.ok(second.parentElement === group)
  assert.ok(view.getByRole('group', { name: 'Requirement: Next' }).parentElement === article)
  assert.equal(group.textContent, 'Requirement: Read textIntroScenario: FirstrepeatScenario: Secondrepeat')
  assert.deepEqual(select(article, source, first.querySelector('p span')!.firstChild!, 2,
    second.querySelector('strong span')!.firstChild!, 3), {
    quote: 'peat\nScenario: Second\nrep', section: 'Scenario: First', revision: 'v1',
    start: { line: 4, column: 3, offset: source.indexOf('repeat') + 2 },
    end: { line: 6, column: 6, offset: source.lastIndexOf('repeat') + 3 },
  })
})

test('ordinary headings close groups and examples stay ordinary', () => {
  const view = show([
    '#### Scenario: Orphan', '### Requirement:   ###', '### Requirement: Valid',
    '#### Scenario:', '#### Scenario: Example', '##### Detail', 'inside',
    '#### Notes', 'outside', '### More', '#### Scenario: Another orphan',
    '> ### Requirement: Quoted', '', '~~~', '### Requirement: Code', '~~~',
  ].join('\n'))
  const requirement = view.getByRole('group', { name: 'Requirement: Valid' })
  const scenario = view.getByRole('group', { name: 'Scenario: Example' })
  assert.equal(view.getAllByRole('group', { name: /^(Requirement|Scenario):/ }).length, 2)
  assert.ok(scenario.contains(view.getByText('inside')))
  assert.ok(!scenario.contains(view.getByText('outside')))
  assert.ok(requirement.contains(view.getByText('outside')))
  assert.ok(!requirement.contains(view.getByText('More')))
  view.getByRole('heading', { name: 'Scenario: Another orphan' })
  view.getByRole('heading', { name: 'Requirement: Quoted' })
  view.getByText('### Requirement: Code')
})

test('delta headings pair theme accents with selectable labels', () => {
  const accents = [
    ['ADDED', 'diff-added'], ['MODIFIED', 'warning'],
    ['REMOVED', 'diff-removed'], ['RENAMED', 'timeline-accent'],
  ]
  const source = accents.map(([operation]) => '## ' + operation + ' Requirements').join('\n')
  const view = show(source)
  for (const [operation, token] of accents) {
    const name = operation + ' Requirements'
    const title = view.getByRole('heading', { name, level: 2 })
    assert.ok(title.classList.contains('border-s-4'))
    assert.ok(title.className.includes('var(--' + token + ')'))
    const selection = select(view.getByRole('article'), source, title, 0, title, 1)
    assert.equal(selection?.quote, name)
    assert.equal(selection?.start.offset, source.indexOf(name))
  }
})

test('delta accents skip prose and example headings', () => {
  const article = show([
    'ADDED Requirements', '', '### MODIFIED Requirements',
    '## REMOVED Requirements in another project', '> ## RENAMED Requirements',
    '', '- ## ADDED Requirements',
  ].join('\n')).getByRole('article')
  assert.equal(article.querySelectorAll('h2,h3').length, 4)
  assert.equal(article.querySelectorAll('.border-s-4').length, 0)
})

test('keyword highlights preserve selections through formatted steps', () => {
  const source = [
    '### Requirement: Read', 'It SHALL work, MUST persist.', '#### Scenario: Save',
    '- **GIVEN** input', '- WHEN ready', '- *THEN* save AND exit',
  ].join('\r\n')
  const article = show(source).getByRole('article')
  const marks = Array.from(article.querySelectorAll('mark'))
  assert.deepEqual(marks.map(mark => mark.textContent), ['SHALL', 'MUST', 'GIVEN', 'WHEN', 'THEN', 'AND'])
  assert.ok(marks.every(mark => mark.classList.contains('bg-accent')))
  assert.equal(article.querySelector('p')?.textContent, 'It SHALL work, MUST persist.')
  assert.deepEqual(select(article, source, marks[0].firstChild!, 1, marks[5].firstChild!, 2), {
    quote: 'HALL work, MUST persist.\nScenario: Save\nGIVEN input\nWHEN ready\nTHEN save AN',
    section: 'Requirement: Read', revision: 'v1',
    start: { line: 2, column: 5, offset: source.indexOf('SHALL') + 1 },
    end: { line: 6, column: 17, offset: source.indexOf('AND') + 2 },
  })
})

test('code and words containing keywords keep their literal text', () => {
  const source = [
    'shall Must CANDY SHALL2 GIVEN_name WHENé 北THEN AND\u0301',
    '', '`MUST AND`', '', '    WHEN THEN', '', '~~~md', '**SHALL** GIVEN', '~~~',
  ].join('\n')
  const article = show(source).getByRole('article')
  assert.deepEqual(Array.from(article.querySelectorAll('code'), code => code.textContent),
    ['MUST AND', 'WHEN THEN', '**SHALL** GIVEN'])
  assert.deepEqual(Array.from(article.querySelectorAll('mark'), mark => mark.textContent), [])
})

test('summarize Tasks once per item without changing selections across groups', () => {
  const source = [
    '- [ ] outside', '## Phase', '- [X] same', '  - [ ] child', '### More', '1. [x] same',
    '## Phase', '- [x] last', '# End', '- [ ] outside',
  ].join('\r\n')
  const view = render(createElement(Markdown, { source, revision: 'v1', tasks: true }))
  const article = view.getByRole('article')
  assert.deepEqual(view.getAllByRole('meter').map(node => node.textContent),
    ['3/6 done · 50%', '2/3 done · 67%', '1/1 done · 100%'])
  assert.ok(view.getAllByRole('checkbox').every(box => box.hasAttribute('disabled')))
  const start = view.getAllByText('same')[1].firstChild!
  const end = view.getByText('last').firstChild!
  const range = select(article, source, start, 1, end, 5)
  assert.equal(range?.quote, 'same\nPhase\n last')
  assert.equal(range?.section, 'More')
  assert.equal(range?.start.offset, source.lastIndexOf('same'))
  assert.equal(range?.end.offset, source.indexOf('last') + 4)
})

test('ignore empty groups and example checklists but show zero percent for real work', () => {
  const source = [
    '## Examples', 'Prose [x] and `- [ ] inline`', '- [y] invalid', '',
    '> - [x] quoted', '', '    - [x] indented', '', '~~~md', '- [X] fenced', '~~~',
  ].join('\n')
  const view = render(createElement(Markdown, { source, revision: 'v1', tasks: true }))
  assert.equal(view.queryAllByRole('meter').length, 0)
  view.rerender(createElement(Markdown, {
    source: source + '\n## Pending\n- [ ] real', revision: 'v2', tasks: true,
  }))
  assert.deepEqual(view.getAllByRole('meter').map(node => node.textContent),
    ['0/1 done · 0%', '0/1 done · 0%'])
})

test('only a leading task marker counts within a multi-paragraph list item', () => {
  const source = '- [x] task\n\n  [ ] continued\n\n- ordinary\n\n  [x] example'
  const view = render(createElement(Markdown, { source, revision: 'v1', tasks: true }))
  assert.equal(view.getByRole('meter').textContent, '1/1 done · 100%')
  assert.equal(view.getAllByRole('checkbox').length, 1)
  const start = view.getByText('[ ] continued').firstChild!
  assert.equal(select(view.getByRole('article'), source, start, 0, start, 3)?.quote, '[ ]')
})

test('fold sections and jump into a nested section while keeping peers closed', () => {
  const view = show('# Start\n## Child\ninside\n# Peer\nother')
  const outline = view.getByRole('combobox', { name: 'Document outline' })
  const sections = view.container.querySelectorAll('details')
  fireEvent.click(view.getByRole('button', { name: 'Collapse all' }))
  assert.deepEqual(Array.from(sections, section => section.open), [false, false, false])
  fireEvent.change(outline, { target: { value: '1' } })
  assert.deepEqual(Array.from(sections, section => section.open), [true, true, false])
  assert.ok(document.activeElement === view.getByRole('heading', { name: 'Child' }))
  fireEvent.click(sections[1].querySelector('summary')!)
  assert.equal(sections[1].open, false)
  fireEvent.click(view.getByRole('button', { name: 'Expand all' }))
  assert.ok(Array.from(sections).every(section => section.open))
})

test('duplicate outline entries use rendered labels and skip quotes and code', () => {
  const view = show('## **Same**\n> ### Ignore\n\n~~~\n# Ignore\n~~~\n\nSame\n----')
  const outline = view.getByRole('combobox') as HTMLSelectElement
  assert.deepEqual(Array.from(outline.options, option => option.text.trim()), ['Document outline', '1. Same', '2. Same'])
  fireEvent.change(outline, { target: { value: '1' } })
  assert.ok(document.activeElement === view.getAllByRole('heading', { name: 'Same' })[1])
})

test('find literal rendered phrases, reveal folds, wrap and preserve selection offsets', () => {
  const source = '# First\nSee **a.b**\n# Next\nsee a.b or see axb'
  const view = show(source)
  fireEvent.click(view.getByRole('button', { name: 'Collapse all' }))
  const article = view.getByRole('article')
  article.focus()
  assert.equal(fireEvent.keyDown(article, { key: 'f', metaKey: true }), false)
  const search = view.getByRole('searchbox', { name: 'Find in document' })
  fireEvent.input(search, { target: { value: 'see a.b' } })
  assert.ok(document.activeElement === search)
  const active = () => article.querySelector('[aria-current="true"]')!
  assert.equal(active().closest('details')?.open, true)
  assert.equal(view.getByRole('status').textContent, '1 of 2')
  const marks = article.querySelectorAll('mark')
  assert.equal(marks.length, 3)
  assert.equal(select(article, source, marks[0].firstChild!, 0, marks[1].firstChild!, 3)?.quote, 'See a.b')
  fireEvent.keyDown(search, { key: 'Enter', shiftKey: true })
  assert.ok(active() === marks[2])
  assert.equal(active().closest('details')?.open, true)
  assert.equal(select(article, source, marks[2].firstChild!, 0)?.start.offset, source.indexOf('see'))
  fireEvent.keyDown(search, { key: 'Enter' })
  assert.ok(active() === marks[0])
  fireEvent.click(view.getByRole('button', { name: 'Next match' }))
  assert.ok(active() === marks[2])
  fireEvent.click(view.getByRole('button', { name: 'Previous match' }))
  assert.ok(active() === marks[0])
  assert.ok(document.activeElement === search)
})

test('keep native shortcuts outside the viewer and clear misses and dismissed searches', () => {
  const view = show('hello')
  const article = view.getByRole('article')
  const outside = document.body.appendChild(document.createElement('textarea'))
  outside.focus()
  for (const modifier of [{ ctrlKey: true }, { metaKey: true }]) {
    assert.equal(fireEvent.keyDown(outside, { key: 'f', ...modifier }), true)
  }
  outside.remove()
  article.focus()
  for (const extra of [{ shiftKey: true }, { altKey: true }, { metaKey: true }]) {
    assert.equal(fireEvent.keyDown(article, { key: 'f', ctrlKey: true, ...extra }), true)
  }
  assert.ok(!view.queryByRole('searchbox'))
  fireEvent.keyDown(article, { key: 'f', ctrlKey: true })
  const input = view.getByRole('searchbox')
  for (const value of ['missing', '']) {
    fireEvent.input(input, { target: { value: 'hello' } })
    fireEvent.input(input, { target: { value } })
    assert.equal(view.getByRole('status').textContent, value ? 'No matches.' : '')
    assert.ok(!article.querySelector('mark'))
  }
  fireEvent.input(input, { target: { value: 'hello' } })
  fireEvent.keyDown(input, { key: 'Escape' })
  assert.ok(!view.queryByRole('searchbox'))
  assert.ok(!article.querySelector('mark'))
  assert.ok(document.activeElement === article)
})

test('local anchor reveals repeated formatted heading and reports missing fragment', () => {
  const view = show('[Gone](#absent) [Jump](#%C3%A9tape-one-1)\n# Étape: One\n## Étape: **One**')
  fireEvent.click(view.getByRole('button', { name: 'Collapse all' }))
  fireEvent.click(view.getByRole('link', { name: 'Gone' }))
  assert.equal(view.getByRole('status').textContent, 'Heading not found.')
  fireEvent.click(view.getByRole('link', { name: 'Jump' }))
  assert.ok(!view.queryByRole('status'))
  assert.ok(document.activeElement === view.getByRole('heading', { level: 2 }))
  assert.ok(Array.from(view.container.querySelectorAll('details')).every(section => section.open))
})

test('unsafe references are refused without opening a tab or leaking destinations', () => {
  const targets = [
    'javascript:danger()', 'https://private.test', '//private.test', '/openspec/specs/o/spec.md',
    '%2fopenspec/specs/o/spec.md', '..%5Ctasks.md', '..%2fspec.md', '%2e%2e/spec.md',
    '../../../openspec/specs/other/spec.md', '../../changes/archive/a/design.md', '../o/spec.md?query',
    'file%3A///secret', 'spec.md#%GG', '%00/spec.md', '../README.md',
  ]
  const view = render(createElement(Markdown, {
    source: targets.map((url, i) => '[Link' + i + '](' + url + ')').join('\n\n'),
    revision: 'v1', path: 'openspec/specs/one/spec.md',
    openDocument: () => assert.fail('Unexpected navigation'),
  }))
  const links = view.getAllByRole('link')
  assert.equal(links.length, targets.length)
  for (const link of links) {
    fireEvent.click(link)
    assert.equal(view.getByRole('status').textContent, 'This link is not a supported OpenSpec destination.')
  }
  assert.ok(!view.container.querySelector('[href],[src]'))
})

test('recover nearby text after insertions and clamp when a shorter revision removes it', t => {
  const bookmark = {}
  let height = 900
  let anchor = 300
  const metrics = dom.window.HTMLElement.prototype
  t.mock.getter(metrics, 'scrollHeight', () => height)
  t.mock.getter(metrics, 'clientHeight', () => 100)
  t.mock.method(metrics, 'getBoundingClientRect', function (this: HTMLElement) {
    const article = this.closest('article')!
    const top = this === article ? 0 : (this.textContent === 'keep' ? anchor : 10) - article.scrollTop
    return new dom.window.DOMRect(0, top, 100, 25)
  })
  const snapshot = (source: string) => createElement(Markdown, { source, revision: source, bookmark })
  const view = render(snapshot('old\n\nkeep'))
  const article = view.getByRole('article')
  article.scrollTop = 310
  fireEvent.scroll(article)
  const previous = article.querySelectorAll('p')[1]
  t.mock.method(previous, 'getBoundingClientRect', () => new dom.window.DOMRect(0, -10, 100, 25))
  anchor = 470
  view.rerender(snapshot('added\n\nold\n\nkeep'))
  assert.equal(view.getByRole('article').scrollTop, 480)
  height = 145
  view.rerender(snapshot('short'))
  assert.equal(view.getByRole('article').scrollTop, 45)
})

test('next reveals the only result again after folding', () => {
  const view = show('# First\nsolo')
  fireEvent.click(view.getByRole('button', { name: 'Find in document' }))
  fireEvent.input(view.getByRole('searchbox'), { target: { value: 'solo' } })
  fireEvent.click(view.getByRole('button', { name: 'Collapse all' }))
  fireEvent.click(view.getByRole('button', { name: 'Next match' }))
  assert.equal(view.container.querySelector('details')?.open, true)
})

test('a selection across folds keeps only the visible quote and original endpoints', () => {
  const source = '# One\nvisible\n## Fold\nsecret\n# Two\nend'
  const view = show(source)
  fireEvent.click(view.getByRole('heading', { name: 'Fold' }))
  const location = select(view.getByRole('article'), source, view.getByText('visible').firstChild!, 0,
    view.getByText('end').firstChild!, 3)
  assert.equal(location?.quote, 'visible\nFold\nTwo\nend')
  assert.equal(location?.end.offset, source.length)
})

test('group named document tools and show keyboard focus through the article', () => {
  const view = show('# Heading\n\n[Jump](#heading)')
  const tools = view.getByRole('group', { name: 'Document tools' })
  assert.ok(tools.classList.contains('flex-wrap'))
  const outline = view.getByRole('combobox', { name: 'Document outline' })
  for (const [name, icon] of [['Collapse all', 'ChevronsUp'], ['Expand all', 'ChevronsDown'], ['Find in document', 'Search']]) {
    const button = view.getByRole('button', { name })
    assert.ok(tools.contains(button))
    assert.equal(button.title, name)
    assert.equal(button.querySelector('[data-icon]')?.getAttribute('data-icon'), icon)
    assert.match(button.className, /focus-visible:outline-2/)
  }
  for (const target of [outline, view.getByRole('article'), view.container.querySelector('summary')!, view.getByRole('link')]) {
    target.focus()
    assert.ok(document.activeElement === target)
    assert.match(target.className, /focus-visible:outline-2/)
  }
})

test('find without headings keeps named navigation and a keyboard return on a miss', () => {
  const view = show('точка 😀')
  assert.ok(!view.queryByRole('combobox'))
  fireEvent.click(view.getByRole('button', { name: 'Find in document' }))
  const input = view.getByRole('searchbox')
  assert.ok(document.activeElement === input)
  fireEvent.input(input, { target: { value: 'ТОЧКА 😀' } })
  assert.equal(view.getByRole('status').textContent, '1 of 1')
  fireEvent.input(input, { target: { value: '別' } })
  assert.equal(view.getByRole('status').textContent, 'No matches.')
  for (const name of ['Previous match', 'Next match', 'Close find']) {
    const button = view.getByRole('button', { name })
    assert.equal(button.title, name)
    assert.equal(button.hasAttribute('disabled'), name !== 'Close find')
    assert.match(button.className, /focus-visible:outline-2/)
  }
  fireEvent.click(view.getByRole('button', { name: 'Close find' }))
  assert.ok(document.activeElement === view.getByRole('article'))
})

test('reveal repeated source ranges through folded sections without confusing repeated text', () => {
  const snapshot = { source: '# A\r\nSame\r\n# B\r\nSame\r\n# C\r\nLast', revision: 'v1' }
  const view = render(createElement(Markdown, snapshot))
  const sections = view.container.querySelectorAll('details')
  for (let i = 0; i < 2; i++) {
    sections.forEach(section => { section.open = false })
    view.rerender(createElement(Markdown, {
      ...snapshot, takeTarget: () => ({ startLineNumber: 4, endLineNumber: 6 }),
    }))
    assert.deepEqual(Array.from(sections, section => section.open), [false, true, true])
  }
})

test('unmapped or blank lines announce a miss and never expand adjacent content', () => {
  const snapshot = { source: '# One\n\n```\na\n\nb\n```', revision: 'v1' }
  const view = render(createElement(Markdown, snapshot))
  const section = view.container.querySelector('details')!
  section.open = false
  for (const line of [50, 0, 2, 5]) {
    view.rerender(createElement(Markdown, {
      ...snapshot, takeTarget: () => ({ startLineNumber: line, endLineNumber: line }),
    }))
    assert.equal(section.open, false)
    assert.equal(view.getByRole('status').textContent, 'The requested lines are unavailable.')
  }
})
