import { MarkdownParser } from '@lezer/markdown'
import assert from 'node:assert/strict'
import test, { after, afterEach } from 'node:test'
import { JSDOM } from 'jsdom'
import { createElement } from 'react'
import { cleanup, render } from '@testing-library/react'
import { Markdown } from '../src/markdown.ts'

const dom = new JSDOM()
Object.assign(globalThis, { window: dom.window, document: dom.window.document })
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

test('HTML, image sources, script links and unfamiliar syntax stay inert', () => {
  const view = show([
    '<script>danger()</script>', '', '<img src="https://invalid.test/">', '',
    '![alt](https://invalid.test/x) [**label**](javascript:danger())', '',
    '<https://invalid.test> and \\*plain*', '', ':::unusual',
  ].join('\n'))
  assert.equal(view.container.querySelector('script,img,a,iframe,style,[src],[href],[contenteditable]'), null)
  view.getByText('<script>danger()</script>')
  view.getByText('alt')
  assert.equal(view.container.querySelector('strong')?.textContent, 'label')
  view.getByText(':::unusual')
  assert.doesNotMatch(view.container.textContent!, /javascript:/)
})

test('parser failure falls back to readable literal text', t => {
  t.mock.method(MarkdownParser.prototype, 'parse', () => { throw new Error('private') })
  const raw = '# still readable\n<img src="x">'
  const view = show(raw)
  assert.equal(view.container.querySelector('pre')?.textContent, raw)
  assert.equal(view.container.querySelector('img'), null)
})
