import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { experimental_createHostEntryHarness } from '@get-bb/plugin-sdk/testing/host'
import entry from '../src/host.ts'
import type { ExperimentalTabRegistration, ExperimentalThreadTabProps } from '@get-bb/plugin-sdk/app'
import { createElement } from 'react'
import { JSDOM } from 'jsdom'
import { draftReviews } from '../src/draft-review.ts'
import { queries } from '../src/activation.ts'
import { restoreNavigation } from '../src/navigation.ts'

const dom = new JSDOM()
Object.assign(globalThis, { window: dom.window, document: dom.window.document })
// Detect input support with jsdom present, but keep the SDK query cache on Node timers.
const { act, fireEvent, render, waitFor } = await import('@testing-library/react')
Reflect.deleteProperty(globalThis, 'window')
const { loadPluginApp, renderSlot } = await import('@get-bb/plugin-sdk/testing/app')
Object.assign(globalThis, { window: dom.window })
after(() => dom.window.close())

const empty = 'No supported documents. Add an active change or a specification under the openspec directory.'
const emptySession = () => ({ members: [], touched: [] })
const initial = {
  scopeId: 'a'.repeat(64), storageError: false,
  navigation: { view: 'all', sort: 'newest', collapsed: [] },
}
const props = { threadId: 't1', environment: { id: 'e1' } }

async function registration() {
  const { tabs } = await loadPluginApp(() => import('../src/app.ts'))
  assert.equal(tabs.filter(tab => tab.availability === 'fixed').length, 1)
  const tab = tabs.find(tab => tab.availability === 'fixed')!
  assert.deepEqual(tab.context, { kind: 'thread' })
  assert.equal(tab.availability, 'fixed')
  assert.equal(tab.title, 'OpenSpec')
  assert.ok(tab.useVisible)
  const fixed = tab as Extract<ExperimentalTabRegistration, { availability: 'fixed', context: { kind: 'thread' } }>
  function Surface(p: ExperimentalThreadTabProps) {
    return createElement('div', null,
      createElement('span', null, fixed.useVisible!(p) ? 'visible' : 'hidden'),
      createElement(fixed.component, p),
    )
  }
  return { tab: fixed, Surface }
}

test('the fixed tab is hidden until its thread workspace qualifies', async () => {
  const { Surface } = await registration()
  for (const result of ['empty', 'detected', 'absent', 'unavailable'] as const) {
    let complete!: (value: typeof result) => void
    const pending = new Promise<typeof result>(resolve => { complete = resolve })
    const slot = renderSlot({ component: Surface }, props, {
      experimental_rpcContract: queries,
      rpc: { activation: () => pending, catalog: () => ({ ...initial, documents: [], partial: false }) },
    })
    try {
      slot.getByText('hidden')
      slot.getByText('Checking for OpenSpec…')
      await act(async () => complete(result))
      await waitFor(() => assert.notEqual(slot.getByRole('status').textContent, 'Checking for OpenSpec…'))
      slot.getByText(['empty', 'detected'].includes(result) ? 'visible' : 'hidden')
      if (result === 'detected') await slot.findByText(empty)
      assert.deepEqual(slot.inspection.rpcCalls, [
        { method: 'activation', input: { threadId: 't1', environmentId: 'e1' } },
        ...result === 'detected' ? [{ method: 'catalog', input: { threadId: 't1', environmentId: 'e1' } }] : [],
      ])
    } finally {
      slot.lifecycle.unmount()
    }
  }
})

test('the panel announces activation loading, unavailable and empty states', async () => {
  const { tab } = await registration()
  for (const [result, message] of [
    ['unavailable', 'OpenSpec is unavailable.'],
    ['empty', empty],
  ] as const) {
    const slot = renderSlot(tab, props, {
      experimental_rpcContract: queries,
      rpc: { activation: () => result },
    })
    try {
      assert.equal(slot.getByRole('status').textContent, 'Checking for OpenSpec…')
      await slot.findByText(message)
      assert.equal(slot.getByRole('status').textContent, message)
    } finally {
      slot.lifecycle.unmount()
    }
  }
})

test('invalidate activation, retry manually and stay idle even in unsupported projects', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const { Surface } = await registration()
  const root = await mkdtemp(join(tmpdir(), 'live-'))
  t.after(() => rm(root, { force: true, recursive: true }))
  const host = experimental_createHostEntryHarness(entry)
  t.after(() => host.experimental_dispose())
  let offline = false
  const slot = renderSlot({ component: Surface }, props, {
    experimental_rpcContract: queries,
    rpc: { activation: async () => {
      if (offline) throw new Error('offline')
      return host.experimental_call('probe', { root })
    } },
  })
  const refresh = async (expected: string) => {
    await slot.behavior.experimental_invalidateRpc(queries.activation.tags({ threadId: 't1', environmentId: 'e1' }))
    await slot.findByText(expected)
  }
  try {
    await slot.findByText('No OpenSpec workspace detected.')
    slot.getByText('hidden')
    await act(async () => t.mock.timers.tick(15000))
    assert.equal(slot.inspection.rpcCalls.length, 1)
    await mkdir(join(root, 'openspec', 'specs'), { recursive: true })
    await refresh('visible')
    offline = true
    await refresh('hidden')
    offline = false
    fireEvent.click(slot.getByRole('button', { name: 'Refresh' }))
    await slot.findByText('visible')
    await rm(join(root, 'openspec'), { recursive: true })
    await refresh('hidden')
  } finally {
    slot.lifecycle.unmount()
  }
  const count = slot.inspection.rpcCalls.length
  t.mock.timers.tick(15000)
  assert.equal(slot.inspection.rpcCalls.length, count)
})

test('ignore late replies and revalidate on return to a cached thread', async t => {
  const { Surface } = await registration()
  let finish!: (value: 'detected') => void
  const late = new Promise<'detected'>(resolve => { finish = resolve })
  let removed = false
  const slot = renderSlot({ component: Surface }, props, {
    experimental_rpcContract: queries,
    rpc: { activation: input => {
      const { threadId, environmentId } = queries.activation.input.parse(input)
      if (threadId === 'other') return late
      return removed || environmentId !== 'e1' ? 'absent' : 'empty'
    } },
  })
  t.after(() => slot.lifecycle.unmount())
  const show = (next: ExperimentalThreadTabProps) => slot.lifecycle.rerender(createElement(Surface, next))
  await slot.findByText('visible')
  show({ ...props, threadId: 'other' })
  slot.getByText('hidden')
  slot.getByText('Checking for OpenSpec…')
  show({ ...props, environment: { id: 'e2' } })
  await slot.findByText('No OpenSpec workspace detected.')
  await act(async () => finish('detected'))
  slot.getByText('hidden')
  slot.getByText('No OpenSpec workspace detected.')
  show({ ...props, environment: null })
  slot.getByText('OpenSpec is unavailable.')
  removed = true
  show(props)
  slot.getByText('hidden')
  await slot.findByText('No OpenSpec workspace detected.')
})

test('All specs announces a pending inventory and explains an archive-only workspace', async t => {
  const { tab } = await registration()
  let finish!: () => void
  const listing = new Promise<void>(resolve => { finish = resolve })
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: { activation: () => 'detected', session: emptySession, catalog: async () => {
      await listing
      return { ...initial, documents: [], partial: false }
    } },
  })
  t.after(() => slot.lifecycle.unmount())
  await slot.findByText('Loading specs…')
  assert.equal(slot.getByRole('status').textContent, 'Loading specs…')
  await act(async () => finish())
  await slot.findByText(empty)
  slot.getByRole('heading', { name: 'OpenSpec' })
})

test('browse the native hierarchy and collapse every level with focusable document actions', async t => {
  const { tab } = await registration()
  const name = 'update-checkout-process'
  const documents = [
    'tasks.md', 'design.md', 'proposal.md', 'specs/cart/menu/spec.md',
  ].map(file => ({ path: `openspec/changes/${name}/${file}`, mtimeMs: 1 }))
  documents.push({ path: 'openspec/specs/store/menu/spec.md', mtimeMs: 2 })
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: { activation: () => 'detected', session: emptySession, catalog: () => ({ ...initial, documents, partial: false }),
      saveNavigation: () => 'saved' },
  })
  t.after(() => slot.lifecycle.unmount())
  await slot.findByText('store/menu')
  const button = (name: string) => slot.getByRole('button', { name })
  const toggle = (name: string) => act(() => button(name).click())
  const group = button(name)
  assert.equal(group.title, name)
  group.focus()
  assert.ok(document.activeElement === group)
  assert.equal(group.parentElement?.textContent, name + 'ProposalDesignTasksSpecscart/menu')
  const icons = new Set<string>()
  for (const label of ['Proposal', 'Design', 'Tasks', 'cart/menu', 'store/menu']) {
    const row = slot.getByTitle(label)
    assert.ok(row === button(label))
    const icon = row.querySelector('[data-icon]')?.getAttribute('data-icon')
    assert.ok(icon)
    icons.add(icon)
  }
  assert.equal(icons.size, 5)
  assert.deepEqual([...icons], ['FileText', 'Layers', 'ListTodo', 'FileDiff', 'openspec-review'])
  for (const [label, expected] of [['Refresh', 'ArrowReloadHorizontal'], ['Collapse all', 'ChevronsUp']]) {
    assert.equal(button(label).title, label)
    assert.equal(button(label).querySelector('[data-icon]')?.getAttribute('data-icon'), expected)
  }
  toggle('Specs')
  assert.ok(!slot.queryByText('cart/menu'))
  slot.getByText('store/menu')
  toggle('Specs')
  toggle('Collapse all')
  for (const root of ['Changes', 'Specifications']) {
    assert.equal(button(root).getAttribute('aria-expanded'), 'false')
  }
  toggle('Changes')
  assert.equal(button(name).getAttribute('aria-expanded'), 'false')
  toggle(name)
  assert.equal(button('Specs').getAttribute('aria-expanded'), 'false')
  toggle('Specs')
  slot.getByText('cart/menu')
})

test('partial listings warn even without rows and keep verified documents visible', async () => {
  const { tab } = await registration()
  for (const documents of [[], [{ path: 'openspec/specs/kept/spec.md', mtimeMs: 1 }]]) {
    const slot = renderSlot(tab, props, {
      experimental_rpcContract: queries,
      rpc: { activation: () => 'detected', session: emptySession, catalog: () => ({ ...initial, documents, partial: true }) },
    })
    try {
      await slot.findByText('Some entries could not be checked. The list may be incomplete.')
      assert.ok(!slot.queryByText(empty))
      if (documents.length) slot.getByText('kept')
    } finally {
      slot.lifecycle.unmount()
    }
  }
})

test('discard cached and late catalogs on thread switches and hide private diagnostics', async t => {
  const { tab } = await registration()
  let failed = false
  let finish!: () => void
  const late = new Promise<void>(resolve => { finish = resolve })
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: { activation: () => 'detected', session: emptySession, catalog: async input => {
      const { threadId } = queries.catalog.input.parse(input)
      if (threadId === 'other') await late
      else if (failed) throw new Error('private data')
      return { ...initial, documents: [{ path: `openspec/specs/${threadId}/spec.md`, mtimeMs: 1 }], partial: false }
    } },
  })
  t.after(() => slot.lifecycle.unmount())
  await slot.findByText('t1')
  slot.lifecycle.rerender(createElement(tab.component, { ...props, threadId: 'other' }))
  assert.ok(!slot.queryByText('t1'))
  await slot.findByText('Loading specs…')
  failed = true
  slot.lifecycle.rerender(createElement(tab.component, props))
  assert.ok(!slot.queryByText('t1'))
  await slot.findByText('OpenSpec is unavailable.')
  await act(async () => finish())
  assert.ok(!slot.queryByText('t1'))
  assert.ok(!slot.queryByText('other'))
  assert.ok(!slot.queryByText(/private data/))
})

const inventory = {
  ...initial,
  documents: [
    { path: 'openspec/changes/edit/design.md', mtimeMs: 1 },
    { path: 'openspec/changes/edit/specs/cart/spec.md', mtimeMs: 2 },
    { path: 'openspec/specs/alpha/spec.md', mtimeMs: 1 },
    { path: 'openspec/specs/omega/spec.md', mtimeMs: 2 },
  ],
  partial: false,
}

test('sort control defaults to newest and keeps the disclosure state', async t => {
  const { tab } = await registration()
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: { activation: () => 'detected', session: emptySession, catalog: () => inventory, saveNavigation: () => 'saved' },
  })
  t.after(() => slot.lifecycle.unmount())
  await slot.findByText('alpha')
  const sort = slot.getByRole('combobox', { name: 'Sort by' }) as HTMLSelectElement
  assert.equal(sort.value, 'newest')
  const names = () => slot.getByText('alpha').closest('ul')?.textContent
  assert.equal(names(), 'omegaalpha')
  act(() => slot.getByRole('button', { name: 'edit' }).click())
  for (const [value, expected] of [['oldest', 'alphaomega'], ['reverseName', 'omegaalpha'], ['name', 'alphaomega']]) {
    fireEvent.change(sort, { target: { value } })
    assert.equal(names(), expected)
    assert.ok(!slot.queryByText('Design'))
  }
})

test('search expands matches temporarily and clearing restores nested disclosure', async t => {
  const { tab } = await registration()
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: { activation: () => 'detected', session: emptySession, catalog: () => inventory, saveNavigation: () => 'saved' },
  })
  t.after(() => slot.lifecycle.unmount())
  await slot.findByText('cart')
  const toggle = (name: string) => act(() => slot.getByRole('button', { name }).click())
  toggle('Specs')
  toggle('Changes')
  const input = slot.getByRole('searchbox', { name: 'Search specs' })
  const search = (value: string) => fireEvent.input(input, { target: { value } })
  search('CART')
  slot.getByText('cart')
  assert.ok(!slot.queryByText('Design'))
  toggle('Collapse all')
  search('edit')
  slot.getByText('cart')
  slot.getByText('Design')
  search('nothing')
  assert.equal(slot.getByRole('status').textContent, 'No matching specs.')
  search(' ')
  slot.getByText('alpha')
  assert.ok(!slot.queryByText('edit'))
  toggle('Changes')
  slot.getByText('Design')
  assert.ok(!slot.queryByText('cart'))
})

test('returning to the tab restores choices without saving search or replacing the preferred view', async t => {
  const { tab } = await registration()
  const writes: unknown[] = []
  let navigation = { view: 'current', sort: 'oldest', collapsed: ['change/edit'] }
  const open = () => renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: {
      activation: () => 'detected', session: () => 'unavailable',
      catalog: () => ({ ...inventory, navigation }),
      saveNavigation: input => {
        writes.push(input)
        navigation = queries.saveNavigation.input.parse(input).navigation
        return 'saved'
      },
    },
  })
  const first = open()
  try {
    await first.findByText('edit')
    first.getByRole('button', { name: 'All specs', pressed: true })
    assert.ok(!first.queryByText('cart'))
    const sort = first.getByRole('combobox') as HTMLSelectElement
    assert.equal(sort.value, 'oldest')
    fireEvent.click(first.getByRole('button', { name: 'Specifications' }))
    fireEvent.input(first.getByRole('searchbox'), { target: { value: 'cart' } })
    first.getByText('cart')
    fireEvent.click(first.getByRole('button', { name: 'Collapse all' }))
    fireEvent.change(sort, { target: { value: 'name' } })
    await waitFor(() => assert.equal(writes.length, 2))
    assert.deepEqual(writes[1], {
      threadId: 't1', environmentId: 'e1', scopeId: initial.scopeId,
      navigation: { view: 'current', sort: 'name', collapsed: ['change/edit', 'specifications'] },
    })
  } finally {
    first.lifecycle.unmount()
  }
  const next = open()
  t.after(() => next.lifecycle.unmount())
  await next.findByText('edit')
  assert.equal((next.getByRole('combobox') as HTMLSelectElement).value, 'name')
  assert.equal((next.getByRole('searchbox') as HTMLInputElement).value, '')
  assert.ok(!next.queryByText('cart'))
  assert.ok(!next.queryByText('omega'))
})

test('storage warnings preserve local navigation and clear after a successful retry', async t => {
  const { tab } = await registration()
  let failed = false
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: {
      activation: () => 'detected', session: emptySession,
      catalog: () => ({ ...inventory, storageError: true }),
      saveNavigation: () => {
        if (failed) throw new Error('private storage detail')
        return 'saved'
      },
    },
  })
  t.after(() => slot.lifecycle.unmount())
  await slot.findByText('cart')
  const warning = 'Navigation may not be remembered.'
  slot.getByText(warning)
  const sort = slot.getByRole('combobox') as HTMLSelectElement
  fireEvent.change(sort, { target: { value: 'reverseName' } })
  await waitFor(() => assert.ok(!slot.queryByText(warning)))
  failed = true
  fireEvent.change(sort, { target: { value: 'oldest' } })
  await slot.findByText(warning)
  assert.ok(!slot.queryByText(/private storage/))
  assert.equal(sort.value, 'oldest')
  failed = false
  fireEvent.change(sort, { target: { value: 'name' } })
  await waitFor(() => assert.ok(!slot.queryByText(warning)))
})

test('collapse all saves only group IDs present in the catalog', async t => {
  const { tab } = await registration()
  const documents = [{ path: 'openspec/changes/one/design.md', mtimeMs: 1 }]
  let collapsed: string[] | undefined
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: {
      activation: () => 'detected', session: emptySession,
      catalog: () => ({ ...inventory, documents }),
      saveNavigation: input => {
        collapsed = queries.saveNavigation.input.parse(input).navigation.collapsed
        return 'saved'
      },
    },
  })
  t.after(() => slot.lifecycle.unmount())
  await slot.findByText('Design')
  fireEvent.click(slot.getByRole('button', { name: 'Collapse all' }))
  await waitFor(() => assert.ok(collapsed))
  assert.deepEqual(collapsed, ['changes', 'change/one'])
})

test('catalog opens native instances with stable keys and distinct titles', async t => {
  const { tab } = await registration()
  const documents = ['changes/cart/specs/shop', 'specs/shop'].map(dir =>
    ({ path: 'openspec/' + dir + '/spec.md', mtimeMs: 1 }))
  const opened: { key?: string, params?: unknown, title?: string }[] = []
  const slot = renderSlot(tab, props, {
    experimental_panel: { openTab(options) {
      assert.deepEqual(options.tab, { id: 'document', context: { kind: 'thread' }, availability: 'action' })
      opened.push(options)
      return true
    } },
    experimental_rpcContract: queries,
    rpc: { activation: () => 'detected', session: emptySession, catalog: () => ({ ...initial, documents, partial: false }) },
  })
  t.after(() => slot.lifecycle.unmount())
  const [delta, canonical] = await slot.findAllByRole('button', { name: 'shop' })
  for (const row of [delta, canonical, delta]) fireEvent.click(row)
  assert.equal(opened.length, 3)
  assert.deepEqual(opened[0], opened[2])
  assert.notEqual(opened[0].key, opened[1].key)
  assert.match(opened[0].key!, new RegExp(initial.scopeId))
  assert.match(opened[0].title!, /cart/)
  assert.match(opened[1].title!, /Specifications/)
  assert.deepEqual(opened[0].params, { path: documents[0].path, scopeId: initial.scopeId })
})

async function documentTab() {
  const { tabs } = await loadPluginApp(() => import('../src/app.ts'))
  const tab = tabs.find(tab => tab.id === 'document')
  assert.equal(tab?.availability, 'action')
  assert.equal(tab.context.kind, 'thread')
  return tab as Extract<ExperimentalTabRegistration, { availability: 'action', context: { kind: 'thread' } }>
}

test('document launcher follows eligibility and opens the fixed catalog', async () => {
  const tab = await documentTab()
  for (const status of ['absent', 'detected'] as const) {
    function Launcher() {
      return createElement('span', null, String(tab.useVisible!(props)))
    }
    const slot = renderSlot({ component: Launcher }, props, {
      experimental_rpcContract: queries, rpc: { activation: () => status },
    })
    try {
      await waitFor(() => assert.ok(slot.inspection.rpcCalls.length))
      await slot.findByText(String(status === 'detected'))
    } finally {
      slot.lifecycle.unmount()
    }
  }
  let opened
  await tab.run!({ ...props, panel: { openTab(options: unknown) { opened = options } } } as Parameters<NonNullable<typeof tab.run>>[0])
  assert.deepEqual(opened, { tab: { id: 'openspec', context: { kind: 'thread' }, availability: 'fixed' } })
})

test('declining a tab leaves the catalog usable and announces failure', async t => {
  const { tab } = await registration()
  const documents = [{ path: 'openspec/changes/cart/tasks.md', mtimeMs: 1 }]
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: { activation: () => 'detected', session: emptySession, catalog: () => ({ ...initial, documents, partial: false }) },
  })
  t.after(() => slot.lifecycle.unmount())
  fireEvent.click(await slot.findByRole('button', { name: 'Tasks' }))
  assert.equal(slot.getByRole('status').textContent, 'Could not open this document.')
  slot.getByRole('searchbox')
})

const params = { scopeId: initial.scopeId, path: 'openspec/specs/shop/spec.md' }
const snapshot = { source: 'Hello 😀', revision: 'b'.repeat(64) }

test('a visible document reads only its scoped snapshot and announces loading', async t => {
  const tab = await documentTab()
  const slot = renderSlot(tab, { ...props, params }, {
    experimental_rpcContract: queries, rpc: { document: () => snapshot },
  })
  t.after(() => slot.lifecycle.unmount())
  assert.equal(slot.getByRole('status').textContent, 'Loading document…')
  await slot.findByText(snapshot.source)
  assert.deepEqual(slot.inspection.rpcCalls, [
    { method: 'document', input: { ...params, threadId: 't1', environmentId: 'e1' } },
  ])
})

test('ignore malformed parameters, hidden tabs and late results after a thread switch', async t => {
  const tab = await documentTab()
  const hidden = renderSlot(tab, { ...props, params }, {
    tabVisible: false, experimental_rpcContract: queries, rpc: { document: () => snapshot },
  })
  t.after(() => hidden.lifecycle.unmount())
  assert.deepEqual(hidden.inspection.rpcCalls, [])
  let finish!: (value: typeof snapshot) => void
  const late = new Promise<typeof snapshot>(resolve => { finish = resolve })
  const slot = renderSlot(tab, { ...props, params: { ...params, root: '/elsewhere' } }, {
    experimental_rpcContract: queries, rpc: { document: input =>
      queries.document.input.parse(input).threadId === 't1' ? late : 'unavailable' },
  })
  t.after(() => slot.lifecycle.unmount())
  slot.getByText('Document unavailable.')
  assert.deepEqual(slot.inspection.rpcCalls, [])
  for (const threadId of ['t1', 't2']) {
    slot.lifecycle.rerender(createElement(tab.component, { ...props, params, threadId }))
  }
  await slot.findByText('Document unavailable.')
  await act(async () => finish(snapshot))
  assert.ok(!slot.queryByText(snapshot.source))
  assert.equal(slot.inspection.rpcCalls.length, 2)
})

test('recheck only affected visible documents and recover after RPC errors', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const tab = await documentTab()
  let failed = false
  function mount(path: string) {
    const slot = renderSlot(tab, { ...props, params: { ...params, path } }, {
      experimental_rpcContract: queries,
      rpc: { document() {
        if (failed && path === params.path) throw new Error('private')
        return snapshot
      } },
    })
    t.after(() => slot.lifecycle.unmount())
    return slot
  }
  const main = mount(params.path)
  const sibling = mount('openspec/specs/other/spec.md')
  await act(async () => {})
  await act(async () => t.mock.timers.tick(15000))
  assert.equal(main.inspection.rpcCalls.length, 1)
  const tags = queries.document.tags({ ...params, threadId: 't1', environmentId: 'e1' })
  failed = true
  await main.behavior.experimental_invalidateRpc(tags)
  await sibling.behavior.experimental_invalidateRpc(tags)
  await main.findByText('Document unavailable.')
  assert.equal(sibling.inspection.rpcCalls.length, 1)
  assert.equal(sibling.container.querySelector('article')?.textContent, snapshot.source)
  failed = false
  await main.behavior.experimental_invalidateRpc(tags)
  await waitFor(() => assert.equal(main.container.querySelector('article')?.textContent, snapshot.source))
  main.lifecycle.unmount()
  await act(async () => t.mock.timers.tick(5000))
  assert.equal(main.inspection.rpcCalls.length, 3)
})

test('distinguish a delta named Tasks from its change checklist', async t => {
  const { tab } = await registration()
  const documents = ['tasks.md', 'specs/Tasks/spec.md'].map(file =>
    ({ path: 'openspec/changes/cart/' + file, mtimeMs: 1 }))
  const titles: (string | undefined)[] = []
  const slot = renderSlot(tab, props, {
    experimental_panel: { openTab(options) { titles.push(options.title); return true } },
    experimental_rpcContract: queries,
    rpc: { activation: () => 'detected', session: emptySession, catalog: () => ({ ...initial, documents, partial: false }) },
  })
  t.after(() => slot.lifecycle.unmount())
  for (const row of await slot.findAllByRole('button', { name: 'Tasks' })) fireEvent.click(row)
  assert.deepEqual(titles, ['Tasks · cart', 'Tasks · cart / Specs'])
})

test('refresh progress only for the active Tasks document', async t => {
  const tab = await documentTab()
  let current = { ...snapshot, source: '- [ ] review' }
  const mount = (path: string) => {
    const slot = renderSlot(tab, { ...props, params: { ...params, path } }, {
      experimental_rpcContract: queries, rpc: { document: () => current },
    })
    t.after(() => slot.lifecycle.unmount())
    return slot
  }
  const tasks = mount('openspec/changes/cart/tasks.md')
  const spec = mount('openspec/changes/cart/specs/Tasks/spec.md')
  await act(async () => {})
  assert.ok(spec.container.querySelector('input:disabled'))
  assert.ok(!spec.container.querySelector('[role=meter]'))
  assert.equal(tasks.getByRole('meter').textContent, '0/1 done · 0%')
  const update = () => tasks.behavior.experimental_invalidateRpc(queries.document.tags({
    ...params, path: 'openspec/changes/cart/tasks.md', threadId: 't1', environmentId: 'e1',
  }))
  const metrics = dom.window.HTMLElement.prototype
  t.mock.getter(metrics, 'scrollHeight', () => 600)
  t.mock.getter(metrics, 'clientHeight', () => 100)
  tasks.container.querySelector('article')!.scrollTop = 73
  current = { source: '- [x] review', revision: 'c'.repeat(64) }
  await update()
  await waitFor(() => assert.equal(tasks.getByRole('meter').textContent, '1/1 done · 100%'))
  assert.equal(tasks.container.querySelector('article')!.scrollTop, 73)
  current = snapshot
  await update()
  await waitFor(() => assert.ok(!tasks.queryByRole('meter')))
})

test('show progress in full and scoped trees through disclosure and sibling searches', async () => {
  const { tab } = await registration()
  for (const view of ['all', 'current']) {
    const documents = [
      { path: 'openspec/changes/edit/tasks.md', mtimeMs: 3, progress: { done: 2, total: 3 } },
      ...inventory.documents,
    ]
    const slot = renderSlot(tab, props, {
      experimental_rpcContract: queries,
      rpc: {
        activation: () => 'detected', saveNavigation: () => 'saved',
        session: () => ({ members: ['openspec/changes/edit'], touched: [] }),
        catalog: () => ({ ...inventory, documents, navigation: { ...initial.navigation, view } }),
      },
    })
    try {
      await slot.findByText('Tasks')
      const group = slot.getByRole('button', { name: 'edit 67%' })
      slot.getByRole('button', { name: 'Tasks 2/3' })
      assert.equal(!!slot.queryByText('alpha'), view === 'all')
      fireEvent.click(group)
      assert.equal(group.getAttribute('aria-expanded'), 'false')
      assert.ok(!slot.queryByText('2/3'))
      const search = slot.getByRole('searchbox')
      fireEvent.input(search, { target: { value: 'cart' } })
      slot.getByRole('button', { name: 'edit 67%' })
      assert.ok(!slot.queryByText('2/3'))
      fireEvent.input(search, { target: { value: '67%' } })
      slot.getByText('No matching specs.')
    } finally {
      slot.lifecycle.unmount()
    }
  }
})

test('refresh catalog counts after saves without losing search or leaking timers', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const { tab } = await registration()
  const root = await mkdtemp(join(tmpdir(), 'counts-'))
  t.after(() => rm(root, { force: true, recursive: true }))
  const host = experimental_createHostEntryHarness(entry)
  t.after(() => host.experimental_dispose())
  const dir = join(root, 'openspec', 'changes', 'edit')
  const path = join(dir, 'tasks.md')
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'design.md'), '')
  await writeFile(path, '- [ ] open')
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: { activation: () => 'detected', session: emptySession, catalog: async input => {
      if (queries.catalog.input.parse(input).threadId !== props.threadId) return inventory
      const result = await host.experimental_call('catalog', { root })
      return result === 'unavailable' ? result : { ...initial, ...result }
    } },
  })
  t.after(() => slot.lifecycle.unmount())
  await slot.findByText('0%')
  const search = slot.getByRole('searchbox') as HTMLInputElement
  fireEvent.input(search, { target: { value: 'edit' } })
  fireEvent.click(slot.getByText('edit'))
  const idle = slot.inspection.rpcCalls.length
  await act(async () => t.mock.timers.tick(15000))
  assert.equal(slot.inspection.rpcCalls.length, idle)
  await writeFile(path, '- [x] closed')
  await slot.behavior.experimental_invalidateRpc(queries.catalog.tags({ threadId: 't1', environmentId: 'e1' }))
  await slot.findByText('100%')
  assert.equal(search.value, 'edit')
  assert.ok(!slot.queryByText('Tasks'))
  fireEvent.click(slot.getByText('edit'))
  slot.getByText('1/1')
  await rm(path)
  await slot.behavior.experimental_invalidateRpc(queries.catalog.tags({ threadId: 't1', environmentId: 'e1' }))
  await slot.findByRole('button', { name: 'edit' })
  assert.ok(!slot.queryByText('Tasks'))
  await writeFile(path, '- [ ] open')
  fireEvent.click(slot.getByRole('button', { name: 'Refresh' }))
  await slot.findByText('0/1')
  slot.lifecycle.rerender(createElement(tab.component, { ...props, threadId: 'other' }))
  await slot.findByText('alpha')
  assert.ok(!slot.queryByText('0/1'))
  const calls = slot.inspection.rpcCalls.length
  slot.lifecycle.unmount()
  await act(async () => t.mock.timers.tick(5000))
  assert.equal(slot.inspection.rpcCalls.length, calls)
})

test('skip hidden catalog scans and avoid overlapping progress reads', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const { tab } = await registration()
  for (const tabVisible of [false, true]) {
    let finish!: () => void
    const pending = new Promise<void>(resolve => { finish = resolve })
    const slot = renderSlot(tab, props, {
      tabVisible, experimental_rpcContract: queries,
      rpc: { activation: () => 'detected', session: emptySession, catalog: async () => {
        await pending
        return inventory
      } },
    })
    try {
      await act(async () => {})
      await act(async () => t.mock.timers.tick(10000))
      const calls = slot.inspection.rpcCalls.filter(call => call.method === 'catalog')
      assert.equal(calls.length, tabVisible ? 1 : 0)
    } finally {
      slot.lifecycle.unmount()
      await act(async () => finish())
    }
  }
})

test('relative references reuse catalog keys, navigate after verification and consume the jump once', async t => {
  const tab = await documentTab()
  const target = { scopeId: initial.scopeId, path: 'openspec/changes/cart/design.md' }
  const opened: { key?: string, params?: unknown, title?: string }[] = []
  const slot = renderSlot(tab, { ...props, params }, {
    experimental_panel: { openTab(options) { opened.push(options); return true } },
    experimental_rpcContract: queries,
    rpc: { document: () => ({ ...snapshot, source: '[Read](../../changes/cart/./design.md#next)' }) },
  })
  t.after(() => slot.lifecycle.unmount())
  fireEvent.click(await slot.findByRole('link', { name: 'Read' }))
  assert.equal(opened[0]?.key, JSON.stringify(target))
  assert.equal(opened[0].title, 'Design · cart')
  assert.deepEqual(opened[0].params, target)
  slot.lifecycle.unmount()
  for (const [threadId, jump] of [['t2', false], ['t1', true], ['t1', false]] as const) {
    const reader = renderSlot(tab, { ...props, threadId, params: target }, {
      experimental_rpcContract: queries,
      rpc: { document: () => ({ ...snapshot, source: '# Intro\n## Next' }) },
    })
    try {
      const heading = await reader.findByRole('heading', { name: 'Next' })
      assert.equal(document.activeElement === heading, jump)
      assert.deepEqual(reader.inspection.rpcCalls, [
        { method: 'document', input: { ...target, threadId, environmentId: 'e1' } },
      ])
    } finally {
      reader.lifecycle.unmount()
    }
  }
})

test('report declined references and panel errors without disclosing diagnostics', async () => {
  const tab = await documentTab()
  for (const fail of [false, true]) {
    const slot = renderSlot(tab, { ...props, params }, {
      experimental_panel: { openTab() {
        if (fail) throw new Error('private')
        return false
      } },
      experimental_rpcContract: queries,
      rpc: { document: () => ({ ...snapshot, source: '[Read](../other/spec.md#missing)' }) },
    })
    try {
      fireEvent.click(await slot.findByRole('link'))
      assert.equal(slot.getByRole('status').textContent, 'Could not open this document.')
      assert.equal(slot.inspection.rpcCalls.length, 1)
    } finally {
      slot.lifecycle.unmount()
    }
  }
})

test('restore reading position and folds across switches, isolate scope and forget on close', async t => {
  const tab = await documentTab()
  const file = { scopeId: initial.scopeId, path: 'openspec/specs/reading/spec.md' }
  const metrics = dom.window.HTMLElement.prototype
  t.mock.getter(metrics, 'scrollHeight', () => 600)
  t.mock.getter(metrics, 'clientHeight', () => 100)
  async function check(threadId: string, scopeId: string, expected: number, save = false) {
    const slot = renderSlot(tab, { ...props, threadId, params: { ...file, scopeId } }, {
      experimental_rpcContract: queries,
      rpc: { document: () => ({ ...snapshot, source: '# One\ncontent\n# Two' }) },
    })
    try {
      const article = await slot.findByRole('article')
      assert.equal(article.scrollTop, expected)
      assert.equal(article.querySelector('details')?.open, expected === 0)
      if (save) {
        fireEvent.click(article.querySelector('summary')!)
        article.scrollTop = 241
        fireEvent.scroll(article)
      }
    } finally {
      slot.lifecycle.unmount()
    }
  }
  await check('t1', file.scopeId, 0, true)
  await check('t2', file.scopeId, 0)
  await check('t1', 'c'.repeat(64), 0)
  await check('t1', file.scopeId, 241)
  await tab.onClose!({ ...props, params: file })
  await check('t1', file.scopeId, 0)
})

test('mark only verified content stale during a temporary failure and retry manually', async t => {
  const tab = await documentTab()
  type Result = typeof snapshot | 'temporary' | 'unavailable'
  let result: Result = 'temporary'
  const slot = renderSlot(tab, { ...props, params }, {
    experimental_rpcContract: queries, rpc: { document: () => result },
  })
  t.after(() => slot.lifecycle.unmount())
  const refresh = async (value: Result) => {
    result = value
    const calls = slot.inspection.rpcCalls.length
    fireEvent.click(slot.getByRole('button', { name: 'Refresh' }))
    await waitFor(() => {
      assert.equal(slot.inspection.rpcCalls.length, calls + 1)
      assert.ok(!slot.getByRole('button', { name: 'Refresh' }).hasAttribute('disabled'))
    })
  }
  await slot.findByText('Document unavailable.')
  await refresh(snapshot)
  const article = slot.getByRole('article')
  await refresh('temporary')
  assert.equal(slot.getByRole('status').textContent, 'Refresh failed. Showing the last verified version.')
  assert.ok(slot.getByRole('article') === article)
  await refresh(snapshot)
  assert.ok(!slot.queryByRole('status'))
  await refresh('unavailable')
  await refresh('temporary')
  slot.getByText('Document unavailable.')
  assert.ok(!slot.queryByRole('article'))
})

test('replace deleted content with missing feedback until the file returns', async t => {
  const tab = await documentTab()
  let result: typeof snapshot | 'missing' | 'temporary' = snapshot
  const slot = renderSlot(tab, { ...props, params }, {
    experimental_rpcContract: queries, rpc: { document: () => result },
  })
  t.after(() => slot.lifecycle.unmount())
  const tags = queries.document.tags({ ...params, threadId: 't1', environmentId: 'e1' })
  await slot.findByText(snapshot.source)
  result = 'missing'
  await slot.behavior.experimental_invalidateRpc(tags)
  await slot.findByText('Document no longer exists.')
  assert.ok(!slot.queryByRole('article'))
  result = 'temporary'
  fireEvent.click(slot.getByRole('button', { name: 'Refresh' }))
  await slot.findByText('Document unavailable.')
  assert.ok(!slot.queryByRole('article'))
  result = snapshot
  await slot.behavior.experimental_invalidateRpc(tags)
  await slot.findByText(snapshot.source)
})

test('verify once per entry even if the SDK supplies a new refetch callback on render', async t => {
  await registration()
  const { useVerified } = await import('../src/refresh.ts')
  const { renderHook } = await import('@testing-library/react')
  let reads = 0
  const hook = renderHook((visible: boolean) => useVerified(params, async () => { reads++ }, visible),
    { initialProps: true })
  t.after(() => hook.unmount())
  await act(async () => {})
  hook.rerender(true)
  assert.equal(reads, 1)
  hook.rerender(false)
  assert.equal(hook.result.current, false)
  hook.rerender(true)
  assert.equal(hook.result.current, false)
  await act(async () => {})
  assert.equal(hook.result.current, true)
  assert.equal(reads, 2)
})

test('manage a filtered change as one member and a canonical row independently', async t => {
  const { tab } = await registration()
  const members = new Set(['openspec/specs/alpha/spec.md'])
  const actions: string[] = []
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: {
      activation: () => 'detected', catalog: () => inventory,
      session: () => ({ members: [...members], touched: [] }),
      updateSession(raw) {
        const { path, action, scopeId } = queries.updateSession.input.parse(raw)
        assert.equal(scopeId, initial.scopeId)
        actions.push(action + ' ' + path)
        const key = path.includes('/changes/') ? 'openspec/changes/edit' : path
        if (action === 'attach') members.add(key)
        else members.delete(key)
        return 'saved'
      },
    },
  })
  t.after(() => slot.lifecycle.unmount())
  const alpha = await slot.findByRole('button', { name: 'Include specification alpha in current session', pressed: true })
  fireEvent.click(alpha)
  await waitFor(() => assert.equal(alpha.getAttribute('aria-pressed'), 'false'))
  const search = slot.getByRole('searchbox')
  fireEvent.input(search, { target: { value: 'cart' } })
  const toggle = slot.getByRole('button', { name: 'Include change edit in current session', pressed: false })
  toggle.focus()
  assert.ok(document.activeElement === toggle)
  fireEvent.click(toggle)
  await waitFor(() => assert.equal(toggle.getAttribute('aria-pressed'), 'true'))
  fireEvent.click(slot.getByText('edit'))
  assert.ok(!slot.queryByText('cart'))
  fireEvent.click(toggle)
  await waitFor(() => assert.equal(toggle.getAttribute('aria-pressed'), 'false'))
  fireEvent.input(search, { target: { value: '' } })
  slot.getByText('Design')
  assert.equal(slot.getAllByRole('button', { name: /^Include / }).length, 3)
  assert.deepEqual(actions, [
    'detach openspec/specs/alpha/spec.md',
    'attach openspec/changes/edit/specs/cart/spec.md',
    'detach openspec/changes/edit/specs/cart/spec.md',
  ])
})

test('failed session reads leave All specs usable and failed writes can be retried', async t => {
  const { tab } = await registration()
  let offline = true
  let attached = false
  let refuse = true
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: {
      activation: () => 'detected', catalog: () => inventory,
      session() {
        if (offline) throw new Error('private data')
        return { members: attached ? ['openspec/specs/alpha/spec.md'] : [], touched: [] }
      },
      updateSession() {
        if (refuse) return 'unavailable'
        attached = true
        return 'saved'
      },
    },
  })
  t.after(() => slot.lifecycle.unmount())
  await slot.findByText('Current session is unavailable.')
  slot.getByText('alpha')
  assert.ok(!slot.queryByText(/private data/))
  assert.ok(!slot.queryByRole('button', { name: /^Include / }))
  offline = false
  fireEvent.click(slot.getByRole('button', { name: 'Retry session' }))
  const toggle = await slot.findByRole('button', { name: /Include specification alpha/ })
  fireEvent.click(toggle)
  const warning = 'Could not update the current session. Try again.'
  await slot.findByText(warning)
  assert.equal(toggle.getAttribute('aria-pressed'), 'false')
  refuse = false
  fireEvent.click(toggle)
  await waitFor(() => assert.equal(toggle.getAttribute('aria-pressed'), 'true'))
  assert.ok(!slot.queryByText(warning))
})

test('default session links to All specs and opening alone never attaches', async t => {
  const { tab } = await registration()
  const views: string[] = []
  let opens = 0
  const slot = renderSlot(tab, props, {
    experimental_panel: { openTab() { opens++; return true } },
    experimental_rpcContract: queries,
    rpc: {
      activation: () => 'detected', session: emptySession,
      catalog: () => ({ ...inventory, navigation: restoreNavigation(undefined) }),
      saveNavigation(input) {
        views.push(queries.saveNavigation.input.parse(input).navigation.view)
        return 'saved'
      },
    },
  })
  t.after(() => slot.lifecycle.unmount())
  const empty = 'No specs in this session yet.'
  await slot.findByText(empty)
  assert.ok(!slot.queryByText('alpha'))
  const current = slot.getByRole('button', { name: 'Current session', pressed: true })
  fireEvent.click(slot.getByRole('button', { name: 'Browse All specs' }))
  slot.getByRole('button', { name: 'All specs', pressed: true })
  fireEvent.click(slot.getByText('alpha'))
  assert.equal(opens, 1)
  fireEvent.click(current)
  slot.getByText(empty)
  await waitFor(() => assert.deepEqual(views, ['all', 'current']))
  assert.ok(!slot.inspection.rpcCalls.some(call => call.method === 'updateSession'))
})

test('share search and ordering while switching between the inventory and its members', async t => {
  const { tab } = await registration()
  const members = ['openspec/changes/edit', 'openspec/specs/alpha/spec.md']
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: {
      activation: () => 'detected', catalog: () => inventory, saveNavigation: () => 'saved',
      session: () => ({ members, touched: [] }),
    },
  })
  t.after(() => slot.lifecycle.unmount())
  await slot.findByRole('button', { name: /Include change edit/, pressed: true })
  const input = slot.getByRole('searchbox') as HTMLInputElement
  const sort = slot.getByRole('combobox') as HTMLSelectElement
  fireEvent.change(sort, { target: { value: 'name' } })
  fireEvent.input(input, { target: { value: 'omega' } })
  slot.getByText('omega')
  fireEvent.click(slot.getByText('Current session'))
  slot.getByText('No matching specs.')
  assert.ok(!slot.queryByText('omega'))
  assert.equal(input.value, 'omega')
  assert.equal(sort.value, 'name')
  fireEvent.input(input, { target: { value: '' } })
  slot.getByText('alpha')
  slot.getByText('cart')
  slot.getByText('Design')
  assert.ok(!slot.queryByText('omega'))
  assert.ok(!slot.queryByRole('button', { name: /^Include / }))
  fireEvent.click(slot.getByText('All specs'))
  assert.equal(slot.getByText('alpha').closest('ul')?.textContent, 'alphaomega')
})

test('show exact session touches and include new siblings without marking them', async t => {
  const { tab } = await registration()
  const documents = [...inventory.documents]
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: {
      activation: () => 'detected',
      catalog: () => ({ ...inventory, documents: [...documents], navigation: restoreNavigation(undefined) }),
      session: () => ({
        members: ['openspec/changes/edit', documents[2].path, documents[3].path],
        touched: [documents[1].path, documents[2].path],
      }),
    },
  })
  t.after(() => slot.lifecycle.unmount())
  await slot.findByText('cart')
  slot.getByRole('button', { name: 'cart Touched' })
  slot.getByRole('button', { name: 'alpha Touched' })
  slot.getByRole('button', { name: 'Design' })
  slot.getByRole('button', { name: 'omega' })
  documents.push({ path: 'openspec/changes/edit/proposal.md', mtimeMs: 2 })
  await slot.behavior.experimental_invalidateRpc(queries.catalog.tags({ threadId: 't1', environmentId: 'e1' }))
  await slot.findByRole('button', { name: 'Proposal' })
  assert.equal(slot.getAllByText('Touched').length, 2)
})

test('switch while membership is pending without losing search or showing unrelated rows', async t => {
  const { tab } = await registration()
  let finish!: () => void
  const pending = new Promise<void>(resolve => { finish = resolve })
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: {
      activation: () => 'detected', catalog: () => inventory, saveNavigation: () => 'saved',
      session: async () => {
        await pending
        return { members: ['openspec/changes/edit'], touched: [] }
      },
    },
  })
  t.after(() => slot.lifecycle.unmount())
  await slot.findByText('alpha')
  fireEvent.input(slot.getByRole('searchbox'), { target: { value: 'omega' } })
  fireEvent.click(slot.getByText('Current session'))
  assert.ok(!slot.queryByText('omega'))
  await act(async () => finish())
  await slot.findByText('No matching specs.')
  assert.equal((slot.getByRole('searchbox') as HTMLInputElement).value, 'omega')
})

test('settings failures have one safe status and preserve manual controls in All specs', async t => {
  const { tab } = await registration()
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: {
      activation: () => 'detected',
      catalog: () => ({ ...inventory, settingsUnavailable: true }),
      session: () => ({ ...emptySession(), settingsUnavailable: true }),
    },
  })
  t.after(() => slot.lifecycle.unmount())
  await slot.findByRole('button', { name: 'Include specification alpha in current session' })
  const message = 'OpenSpec settings unavailable. Refresh to try again.'
  assert.ok(slot.queryByText(message)?.getAttribute('role') === 'status')
})

test('explain partial and disabled tracking and manual attachment only in Current session', async t => {
  const { tab } = await registration()
  for (const [status, message] of [
    [{}, 'Some agent edits may be missed. Add specs manually in All specs.'],
    [{ trackingDisabled: true }, 'Agent edits are not added automatically. Add specs manually in All specs.'],
    [{ historyUnavailable: true }, 'Edit history unavailable. Add specs manually in All specs.'],
  ] as const) {
    const slot = renderSlot(tab, props, {
      experimental_rpcContract: queries,
      rpc: {
        activation: () => 'detected',
        session: () => ({ ...emptySession(), ...status }),
        catalog: () => ({ ...inventory, navigation: restoreNavigation(undefined) }),
        saveNavigation: () => 'saved',
      },
    })
    t.after(() => slot.lifecycle.unmount())
    await slot.findByText('No specs in this session yet.')
    assert.ok(slot.queryByText(message)?.getAttribute('role') === 'status')
    fireEvent.click(slot.getByText('All specs'))
    assert.ok(!slot.queryByText(message))
    slot.getByRole('button', { name: 'Include specification alpha in current session' })
    slot.lifecycle.unmount()
  }
})

test('clear a filtered session with retry and preserve search in All specs', async t => {
  const { tab } = await registration()
  let members = ['openspec/changes/edit', 'openspec/specs/alpha/spec.md']
  let attempt = 0
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: {
      activation: () => 'detected', catalog: () => inventory, saveNavigation: () => 'saved',
      session: () => ({ members, touched: [] }),
      clearSession(raw) {
        assert.equal(queries.clearSession.input.parse(raw).scopeId, initial.scopeId)
        if (!attempt++) throw new Error('private failure')
        members = []
        return 'saved'
      },
    },
  })
  t.after(() => slot.lifecycle.unmount())
  await slot.findByRole('button', { name: /Include change edit/, pressed: true })
  const input = slot.getByRole('searchbox') as HTMLInputElement
  fireEvent.input(input, { target: { value: 'alpha' } })
  fireEvent.click(slot.getByText('Current session'))
  const clear = slot.queryByRole('button', { name: 'Clear session' })
  assert.ok(clear)
  clear.focus()
  assert.ok(document.activeElement === clear)
  fireEvent.click(clear)
  await slot.findByText('Could not update the current session. Try again.')
  assert.ok(!slot.queryByText(/private failure/))
  slot.getByText('alpha')
  fireEvent.click(clear)
  await slot.findByText('No specs in this session yet.')
  assert.ok(!slot.queryByRole('button', { name: 'Clear session' }))
  fireEvent.click(slot.getByText('All specs'))
  assert.equal(input.value, 'alpha')
  slot.getByRole('button', { name: /Include specification alpha/, pressed: false })
  fireEvent.input(input, { target: { value: '' } })
  slot.getByRole('button', { name: /Include change edit/, pressed: false })
})

function selectPassage(start: Node, left = 0, end = start, right = end.textContent!.length) {
  document.getSelection()!.setBaseAndExtent(start, left, end, right)
  fireEvent(document, new window.Event('selectionchange'))
}

test('copy a formatted selection through BB as plain text', async t => {
  const tab = await documentTab()
  const slot = renderSlot(tab, { ...props, params }, {
    experimental_rpcContract: queries,
    rpc: { document: () => ({ ...snapshot, source: 'Hello **😀**' }) },
  })
  t.after(() => slot.lifecycle.unmount())
  const article = await slot.findByRole('article')
  selectPassage(article.querySelector('span')!.firstChild!, 1, article.querySelector('strong span')!.firstChild!)
  assert.ok(fireEvent.keyDown(article, { key: 'c', metaKey: true }))
  fireEvent.click(slot.getByRole('button', { name: 'Copy' }))
  await slot.findByText('Copied.')
  assert.deepEqual(slot.inspection.experimental_clipboardWrites, [{ text: 'ello 😀' }])
})

test('clipboard denial allows retry without private details', async t => {
  const tab = await documentTab()
  let attempts = 0
  const slot = renderSlot(tab, { ...props, params }, {
    experimental_rpcContract: queries, rpc: { document: () => snapshot },
    experimental_copyToClipboard: async () => ++attempts > 1,
  })
  t.after(() => slot.lifecycle.unmount())
  selectPassage((await slot.findByText(snapshot.source)).firstChild!)
  const copy = slot.getByRole('button', { name: 'Copy' })
  await act(async () => { fireEvent.click(copy) })
  slot.getByText('Could not copy. Try again.')
  fireEvent.click(copy)
  await slot.findByText('Copied.')
})

test('prepare a task quote by keyboard and keep it locally without a comment', async t => {
  const tab = await documentTab()
  const file = { ...params, path: 'openspec/changes/notes/tasks.md' }
  const slot = renderSlot(tab, { ...props, params: file }, {
    experimental_rpcContract: queries,
    rpc: { document: () => ({ ...snapshot, source: '## Work\r\n- [ ] **Try this**' }) },
  })
  t.after(() => slot.lifecycle.unmount())
  const article = await slot.findByRole('article')
  selectPassage(article.querySelector('strong span')!.firstChild!)
  const add = slot.getByRole('button', { name: 'Add to chat' })
  assert.ok(add.querySelector('svg'))
  assert.ok(!fireEvent.keyDown(article, { key: 'Enter', altKey: true }))
  const field = slot.getByRole('textbox', { name: 'Comment (optional)' })
  assert.ok(document.activeElement === field)
  document.getSelection()!.removeAllRanges()
  fireEvent(document, new window.Event('selectionchange'))
  slot.getByText('Chat unavailable. Notes stay here until you close this tab or reload BB.')
  assert.ok(!slot.queryByRole('button', { name: /send|submit/i }))
  fireEvent.click(slot.getByRole('button', { name: 'Keep locally' }))
  slot.getByText('Unsent · 1')
  assert.ok(article.querySelector('input')?.disabled)
  assert.deepEqual(slot.inspection.rpcCalls.map(call => call.method), ['document'])
})

test('local annotations follow only a verified open document in the same thread and workspace', async () => {
  const tab = await documentTab()
  const file = { ...params, path: 'openspec/specs/notes/spec.md' }
  const first = { ...props, params: file }
  const second = { ...first, threadId: 't2' }
  async function visit(input: typeof first, expected?: string, write?: string, changed = false) {
    const slot = renderSlot(tab, input, {
      experimental_rpcContract: queries,
      rpc: { document: () => changed ? { ...snapshot, source: 'Changed', revision: 'c'.repeat(64) } : snapshot },
    })
    try {
      assert.ok(!slot.queryByRole('textbox'))
      const article = await slot.findByRole('article')
      assert.equal(!!article.querySelector('[data-review]'), !!expected && !changed)
      if (expected) {
        slot.getByText(expected)
        if (changed) slot.getByText('Outdated · Original quote and location.')
      } else {
        assert.ok(!slot.queryByText(/Unsent/))
      }
      if (write) {
        selectPassage(article.querySelector('span')!.firstChild!)
        fireEvent.click(slot.getByRole('button', { name: 'Add to chat' }))
        fireEvent.input(slot.getByRole('textbox'), { target: { value: write } })
        fireEvent.click(slot.getByRole('button', { name: 'Keep locally' }))
      }
    } finally {
      slot.lifecycle.unmount()
    }
  }
  await visit(first, undefined, 'First thread')
  await visit(second, undefined, 'Second thread')
  await visit({ ...first, params: { ...file, scopeId: 'e'.repeat(64) } })
  await visit({ ...first, environment: { id: 'e2' } })
  await visit({ ...first, params })
  await visit(first, 'First thread')
  await visit(first, 'First thread', undefined, true)
  await tab.onClose!(first)
  await visit(first)
  await visit(second, 'Second thread')
  await tab.onClose!(second)
})

const chatScope = { kind: 'thread', threadId: 't1', environmentId: 'e1', projectId: 'project' } as const
const chatTab = { ...props, params: { ...params, path: 'openspec/specs/chat/spec.md' } }

test('append one compact review pill to the native draft without replacing content or submitting', async () => {
  const tab = await documentTab()
  const before = {
    text: '😀 @team   ', mentions: [{ kind: 'project' as const, label: 'team', from: 3, to: 8, projectId: 'team' }],
    attachments: [{ type: 'localFile' as const, name: 'keep', path: 'keep', sourceProjectId: 'other' }],
  }
  for (const comment of ['', 'More "detail"\n@please']) {
    const slot = renderSlot(tab, chatTab, {
      pluginId: 'openspec', composer: { scope: chatScope, ...before }, experimental_rpcContract: queries,
      rpc: { updateSession: () => 'saved', document: () => ({ ...snapshot, source: '# Topic\r\nHello 😀\n\nPrivate' }) },
    })
    try {
      selectPassage((await slot.findByText(snapshot.source)).firstChild!)
      fireEvent.click(slot.getByRole('button', { name: 'Add to chat' }))
      slot.getByText(/Copying this pill/)
      if (comment) fireEvent.input(slot.getByRole('textbox'), { target: { value: comment } })
      await act(async () => { fireEvent.click(slot.getByRole('button', { name: 'Add' })) })
      const { draft, submits } = slot.inspection.composer
      assert.deepEqual(submits, [])
      const input = { threadId: 't1', environmentId: 'e1', ...chatTab.params }
      assert.deepEqual(slot.inspection.rpcCalls, [
        { method: 'document', input },
        { method: 'document', input },
        { method: 'updateSession', input: { ...input, action: 'review' } },
      ])
      assert.deepEqual(draft.attachments, before.attachments)
      assert.deepEqual(draft.mentions.slice(0, 1), before.mentions)
      const marker = draft.mentions[1]
      assert.ok(marker?.kind === 'plugin' && marker.pluginId === 'openspec' && marker.provider === 'review')
      assert.equal(marker.icon, 'openspec-review')
      assert.equal(marker.label, 'OpenSpec · Hello 😀')
      assert.equal(draft.text.slice(0, marker.from), before.text)
      assert.equal(draft.text.slice(marker.to), '')
      assert.match(marker.id, /^v4\./)
      const [entry] = draftReviews(draft, { ...chatScope, ...chatTab.params })
      assert.deepEqual(entry.start, { line: 2, column: 1, offset: 9 })
      assert.deepEqual(entry.end, { line: 2, column: 9, offset: 17 })
      assert.equal(entry.comment, comment || undefined)
      assert.ok(!slot.queryByRole('textbox'))
    } finally {
      slot.lifecycle.unmount()
      await tab.onClose!(chatTab)
    }
  }
  const app = await loadPluginApp(() => import('../src/app.ts'))
  assert.ok(app.icons.some(icon => icon.name === 'openspec-review'))
})

test('confirmation rechecks the verified revision and abandons a superseded composer', async t => {
  const tab = await documentTab()
  let calls = 0
  let resolve!: (value: typeof snapshot) => void
  const pending = new Promise<typeof snapshot>(ok => { resolve = ok })
  const slot = renderSlot(tab, chatTab, {
    composer: { scope: chatScope }, experimental_rpcContract: queries,
    rpc: { document: () => {
      calls++
      if (calls === 1) return snapshot
      if (calls === 2) return { ...snapshot, revision: 'c'.repeat(64) }
      return pending
    } },
  })
  t.after(() => { slot.lifecycle.unmount(); return tab.onClose!(chatTab) })
  selectPassage((await slot.findByText(snapshot.source)).firstChild!)
  const click = (name: string) => fireEvent.click(slot.getByRole('button', { name }))
  click('Add to chat')
  fireEvent.input(slot.getByRole('textbox'), { target: { value: 'Keep me' } })
  await act(async () => { click('Add') })
  assert.equal(slot.inspection.composer.text, '')
  slot.getByText('Could not add to chat. Try again.')
  click('Add')
  await slot.behavior.setComposerScope({ ...chatScope, threadId: 'other' })
  await slot.behavior.setComposerScope(chatScope)
  await act(async () => resolve(snapshot))
  assert.equal(calls, 3)
  assert.equal(slot.inspection.composer.text, '')
  slot.getByDisplayValue('Keep me')
  assert.ok(!slot.inspection.rpcCalls.some(call => call.method === 'updateSession'))
})

async function reviewDraft(comment = 'Draft note') {
  const tab = await documentTab()
  const slot = renderSlot(tab, chatTab, {
    pluginId: 'openspec', composer: { scope: chatScope }, experimental_rpcContract: queries,
    rpc: { document: () => snapshot, updateSession: () => 'saved' },
  })
  try {
    selectPassage((await slot.findByText(snapshot.source)).firstChild!)
    fireEvent.click(slot.getByRole('button', { name: 'Add to chat' }))
    if (comment) fireEvent.input(slot.getByRole('textbox'), { target: { value: comment } })
    await act(async () => { fireEvent.click(slot.getByRole('button', { name: 'Add' })) })
    return slot.inspection.composer.draft
  } finally {
    slot.lifecycle.unmount()
    await tab.onClose!(chatTab)
  }
}

test('restore only matching chat highlights and follow native draft removal', async () => {
  const draft = await reviewDraft()
  const tab = await documentTab()
  for (const scopeId of ['d'.repeat(64), initial.scopeId]) {
    const target = { ...chatTab, params: { ...chatTab.params, scopeId } }
    const slot = renderSlot(tab, target, {
      pluginId: 'openspec', composer: { scope: chatScope, ...draft },
      experimental_rpcContract: queries, rpc: { document: () => snapshot, updateSession: () => 'saved' },
    })
    try {
      const article = await slot.findByRole('article')
      const marked = () => !!article.querySelector('[data-review]')
      assert.equal(marked(), scopeId === initial.scopeId)
      if (marked()) {
        slot.getByText('Draft note')
        await slot.behavior.setComposerText(draft.text.slice(draft.mentions[0].to))
        assert.ok(!marked())
        assert.ok(!slot.queryByText('Draft note'))
        assert.equal(slot.inspection.composer.text, '')
      }
    } finally {
      slot.lifecycle.unmount()
      await tab.onClose!(target)
    }
  }
})

test('edit and delete one repeated draft review and rebase later native mentions', async t => {
  const first = await reviewDraft('One')
  const second = await reviewDraft('Two')
  const shift = first.text.length
  const rest = second.mentions.map(m => ({ ...m, from: m.from + shift, to: m.to + shift }))
  const attachments = [{ type: 'localImage' as const, path: 'image', name: 'image' }]
  const tab = await documentTab()
  const slot = renderSlot(tab, chatTab, {
    pluginId: 'openspec', experimental_rpcContract: queries, rpc: { document: () => snapshot, updateSession: () => 'saved' },
    composer: { scope: chatScope, attachments, text: first.text + second.text, mentions: [...first.mentions, ...rest] },
  })
  t.after(() => { slot.lifecycle.unmount(); return tab.onClose!(chatTab) })
  await slot.findByText('Unsent · 2')
  const click = (name: string) => fireEvent.click(slot.getByRole('button', { name }))
  click('Edit')
  fireEvent.input(slot.getByRole('textbox'), { target: { value: 'One 🐝' } })
  await act(async () => { click('Save') })
  const { composer } = slot.inspection
  assert.equal(composer.text, first.text + second.text)
  assert.equal(draftReviews(composer.draft, { ...chatScope, ...chatTab.params })[0].comment, 'One 🐝')
  assert.deepEqual(composer.draft.mentions[1], rest[0])
  click('Delete')
  assert.deepEqual(composer.draft, { ...second, attachments })
  slot.getByText('Two')
  click('Delete')
  assert.deepEqual(composer.draft, { text: '', mentions: [], attachments })
  assert.ok(!slot.getByRole('article').querySelector('[data-review]'))
})

test('refuse ambiguous or externally modified draft reviews without overwriting user text', async () => {
  const draft = await reviewDraft('Old')
  const tab = await documentTab()
  for (const duplicate of [true, false]) {
    const shift = draft.text.length
    const copy = draft.mentions.map(m => ({ ...m, from: m.from + shift, to: m.to + shift }))
    const slot = renderSlot(tab, chatTab, {
      pluginId: 'openspec', experimental_rpcContract: queries, rpc: { document: () => snapshot, updateSession: () => 'saved' },
      composer: { scope: chatScope, ...duplicate ? {
        text: draft.text.repeat(2), mentions: [...draft.mentions, ...copy],
      } : draft },
    })
    try {
      await slot.findByRole('article')
      const click = (name: string) => fireEvent.click(slot.getByRole('button', { name }))
      click('Edit')
      if (!duplicate) await slot.behavior.setComposerText(draft.text.replace('Hello', 'Other'))
      const before = slot.inspection.composer.draft
      fireEvent.input(slot.getByRole('textbox'), { target: { value: 'Overwrite' } })
      await act(async () => { click('Save') })
      assert.deepEqual(slot.inspection.composer.draft, before)
      slot.getByText('Could not change this review. Check the current draft.')
      slot.getByDisplayValue('Overwrite')
    } finally {
      slot.lifecycle.unmount()
      await tab.onClose!(chatTab)
    }
  }
})

test('attach only after review insertion and recover separately from session failure', async t => {
  const tab = await documentTab()
  const updates: unknown[] = []
  const slot = renderSlot(tab, chatTab, {
    pluginId: 'openspec', composer: { scope: chatScope }, experimental_rpcContract: queries,
    rpc: { document: () => snapshot, updateSession: input => {
      updates.push(input)
      return updates.length === 1 ? 'unavailable' : 'saved'
    } },
  })
  t.after(() => { slot.lifecycle.unmount(); return tab.onClose!(chatTab) })
  const article = await slot.findByRole('article')
  const click = (name: string) => fireEvent.click(slot.getByRole('button', { name }))
  for (const confirm of ['Cancel', 'Add']) {
    selectPassage(article.querySelector('span')!.firstChild!)
    click('Add to chat')
    assert.deepEqual(updates, [])
    await act(async () => { click(confirm) })
  }
  const action = { threadId: 't1', environmentId: 'e1', ...chatTab.params, action: 'review' }
  assert.deepEqual(updates, [action])
  const before = slot.inspection.composer.draft
  assert.equal(before.mentions.length, 1)
  slot.getByText('Added to chat. Could not update the current session.')
  await act(async () => { click('Retry attachment') })
  assert.deepEqual(slot.inspection.composer.draft, before)
  assert.ok(!slot.queryByText('Retry attachment'))
  click('Delete')
  assert.deepEqual(updates, [action, action])
})

test('moving a local note to a recovered composer leaves just the draft review', async t => {
  const tab = await documentTab()
  const slot = renderSlot(tab, chatTab, {
    pluginId: 'openspec', experimental_rpcContract: queries,
    rpc: { document: () => snapshot, updateSession: () => 'saved' },
  })
  t.after(() => { slot.lifecycle.unmount(); return tab.onClose!(chatTab) })
  selectPassage((await slot.findByText(snapshot.source)).firstChild!)
  const click = (name: string) => fireEvent.click(slot.getByRole('button', { name }))
  click('Add to chat')
  click('Keep locally')
  await slot.behavior.setComposerScope(chatScope)
  click('Edit')
  await act(async () => { click('Add') })
  assert.equal(slot.inspection.composer.draft.mentions.length, 1)
  assert.ok(!slot.queryByText('Unsent · 2'))
  click('Delete')
  assert.equal(slot.inspection.composer.text, '')
  assert.ok(!slot.queryByText(/Unsent/))
})

test('a submitting composer retains the quote for retry without changing draft or session', async t => {
  const tab = await documentTab()
  const slot = renderSlot(tab, chatTab, {
    composer: { scope: chatScope, isSubmitting: true, text: 'Original' },
    experimental_rpcContract: queries, rpc: { document: () => snapshot },
  })
  t.after(() => { slot.lifecycle.unmount(); return tab.onClose!(chatTab) })
  selectPassage((await slot.findByText(snapshot.source)).firstChild!)
  fireEvent.click(slot.getByRole('button', { name: 'Add to chat' }))
  await act(async () => { fireEvent.click(slot.getByRole('button', { name: 'Add' })) })
  slot.getByText('Could not add to chat. Try again.')
  assert.equal(slot.inspection.composer.text, 'Original')
  assert.deepEqual(slot.inspection.rpcCalls.map(call => call.method), ['document'])
})

test('a copied marker claiming unrelated draft text cannot grant viewer deletion', async t => {
  const draft = await reviewDraft()
  const tab = await documentTab()
  const prefix = 'Preserve this '
  const slot = renderSlot(tab, chatTab, {
    pluginId: 'openspec', experimental_rpcContract: queries, rpc: { document: () => snapshot },
    composer: { scope: chatScope, text: prefix + draft.text,
      mentions: draft.mentions.map(m => ({ ...m, to: m.to + prefix.length })) },
  })
  t.after(() => { slot.lifecycle.unmount(); return tab.onClose!(chatTab) })
  const article = await slot.findByRole('article')
  assert.ok(!article.querySelector('[data-review]'))
  assert.ok(!slot.queryByRole('button', { name: 'Delete' }))
})

test('removing a draft entry during editing clears the mark and cannot recreate the entry', async t => {
  const draft = await reviewDraft()
  const tab = await documentTab()
  const slot = renderSlot(tab, chatTab, {
    pluginId: 'openspec', experimental_rpcContract: queries, rpc: { document: () => snapshot },
    composer: { scope: chatScope, ...draft },
  })
  t.after(() => { slot.lifecycle.unmount(); return tab.onClose!(chatTab) })
  const article = await slot.findByRole('article')
  fireEvent.click(slot.getByRole('button', { name: 'Edit' }))
  await slot.behavior.setComposerText('')
  assert.ok(!article.querySelector('[data-review]'))
  await act(async () => { fireEvent.click(slot.getByRole('button', { name: 'Save' })) })
  slot.getByText('Could not change this review. Check the current draft.')
  assert.equal(slot.inspection.composer.text, '')
})

test('shift draft highlights and include current coordinates alongside the origin', async t => {
  const draft = await reviewDraft()
  const tab = await documentTab()
  const shifted = { source: 'Intro\r\n\r\n' + snapshot.source, revision: 'd'.repeat(64) }
  const slot = renderSlot(tab, chatTab, {
    pluginId: 'openspec', composer: { scope: chatScope, ...draft },
    experimental_rpcContract: queries, rpc: { document: () => shifted },
  })
  t.after(() => { slot.lifecycle.unmount(); return tab.onClose!(chatTab) })
  const article = await slot.findByRole('article')
  assert.equal(article.querySelector('[data-review]')?.textContent, snapshot.source)
  const { composer } = slot.inspection
  const body = () => draftReviews(composer.draft, { ...chatScope, ...chatTab.params })[0]
  assert.equal(body().start.line, 1)
  assert.equal(body().current!.start.line, 3)
  assert.equal(body().current!.start.offset, 9)
  assert.equal(body().current!.end.offset, 17)
  fireEvent.click(slot.getByRole('button', { name: 'Edit' }))
  fireEvent.input(slot.getByRole('textbox'), { target: { value: 'Updated' } })
  await act(async () => { fireEvent.click(slot.getByRole('button', { name: 'Save' })) })
  assert.equal(body().comment, 'Updated')
  assert.equal(body().current!.start.line, 3)
})

test('open a verified rename with local and draft feedback but ignore copies and foreign scopes', async () => {
  const tab = await documentTab()
  const fileId = 'c'.repeat(64)
  const options = { experimental_rpcContract: queries,
    rpc: { document: () => ({ ...snapshot, fileId }), updateSession: () => 'saved' as const } }
  const slot = renderSlot(tab, chatTab, { pluginId: 'openspec', ...options })
  async function add(button: string, text: string) {
    selectPassage((await slot.findByRole('article')).querySelector('span')!.firstChild!)
    fireEvent.click(slot.getByRole('button', { name: 'Add to chat' }))
    fireEvent.input(slot.getByRole('textbox'), { target: { value: text } })
    await act(async () => { fireEvent.click(slot.getByRole('button', { name: button })) })
  }
  await add('Keep locally', 'Local')
  await slot.behavior.setComposerScope(chatScope)
  await add('Add', 'Chat')
  const draft = slot.inspection.composer.draft
  slot.lifecycle.unmount()
  const path = 'openspec/specs/moved/spec.md'
  for (const [scopeId, token, match] of [
    [initial.scopeId, 'b'.repeat(64), false], ['e'.repeat(64), fileId, false], [initial.scopeId, fileId, true],
  ] as const) {
    const target = { ...props, params: { scopeId, path } }
    const moved = renderSlot(tab, target, {
      pluginId: 'openspec', composer: { scope: chatScope, ...draft }, experimental_rpcContract: queries,
      rpc: { document: () => ({ ...snapshot, fileId: token }) },
    })
    try {
      const article = await moved.findByRole('article')
      assert.equal(!!article.querySelector('[data-review]'), match)
      if (match) {
        moved.getByText('Unsent · 2')
        moved.getByText('Local')
        const body = draftReviews(moved.inspection.composer.draft, { ...chatScope, ...target.params })[0]
        assert.equal(body.current?.path, path)
        assert.equal(body.path, chatTab.params.path)
      }
    } finally {
      moved.lifecycle.unmount()
      await tab.onClose!(target)
    }
  }
  await tab.onClose!(chatTab)
})

test('warn about changed or repeated quotes and mark the original draft context outdated', async () => {
  const draft = await reviewDraft()
  const tab = await documentTab()
  for (const source of ['Gone', snapshot.source + '\n' + snapshot.source]) {
    const slot = renderSlot(tab, chatTab, {
      pluginId: 'openspec', composer: { scope: chatScope, ...draft },
      experimental_rpcContract: queries, rpc: { document: () => ({ source, revision: 'd'.repeat(64) }) },
    })
    try {
      const article = await slot.findByRole('article')
      assert.ok(!article.querySelector('[data-review]'))
      assert.equal(slot.inspection.composer.text, '@OpenSpec · Outdated · Hello 😀')
      const [body] = draftReviews(slot.inspection.composer.draft, { ...chatScope, ...chatTab.params })
      assert.equal(body.outdated, true)
      assert.equal(body.current, undefined)
      assert.equal(body.start.line, 1)
      assert.equal(body.quote, snapshot.source)
      assert.equal(body.comment, 'Draft note')
      slot.getByText(/Outdated/)
    } finally {
      slot.lifecycle.unmount()
      await tab.onClose!(chatTab)
    }
  }
})

test('deleted documents keep the editor and allow verified outdated handoff after retry', async t => {
  const tab = await documentTab()
  let result: typeof snapshot | 'missing' | 'unavailable' = snapshot
  const slot = renderSlot(tab, chatTab, {
    pluginId: 'openspec', composer: { scope: chatScope }, experimental_rpcContract: queries,
    rpc: { document: () => result },
  })
  t.after(() => { slot.lifecycle.unmount(); return tab.onClose!(chatTab) })
  selectPassage((await slot.findByText(snapshot.source)).firstChild!)
  const click = (name: string) => fireEvent.click(slot.getByRole('button', { name }))
  click('Add to chat')
  fireEvent.input(slot.getByRole('textbox'), { target: { value: 'Save me' } })
  result = 'missing'
  await slot.behavior.experimental_invalidateRpc(queries.document.tags({ ...chatTab.params, threadId: 't1', environmentId: 'e1' }))
  await slot.findByText('Document no longer exists.')
  assert.ok(!slot.queryByRole('article'))
  assert.ok(slot.queryByRole('textbox'))
  slot.getByText(/Outdated/)
  result = 'unavailable'
  await act(async () => { click('Add outdated quote to Chat') })
  slot.getByDisplayValue('Save me')
  assert.equal(slot.inspection.composer.text, '')
  result = 'missing'
  await act(async () => { click('Add outdated quote to Chat') })
  const { draft } = slot.inspection.composer
  const [payload] = draftReviews(draft, { ...chatScope, ...chatTab.params })
  assert.equal(payload.outdated, true)
  assert.equal(payload.path, chatTab.params.path)
  assert.equal(payload.comment, 'Save me')
  assert.equal(payload.quote, snapshot.source)
  assert.equal(payload.start.line, 1)
  assert.equal(payload.end.line, 1)
  assert.ok(!slot.inspection.rpcCalls.some(call => call.method === 'updateSession'))
})

test('a conflicting entry stops reconciliation without partially rewriting the draft', async t => {
  const first = await reviewDraft('One')
  const second = await reviewDraft('Two')
  const text = first.text + second.text.repeat(2)
  const mentions = [...first.mentions, ...[first.text.length, first.text.length + second.text.length]
    .flatMap(shift => second.mentions.map(m => ({ ...m, from: m.from + shift, to: m.to + shift })))]
  const tab = await documentTab()
  const slot = renderSlot(tab, chatTab, {
    pluginId: 'openspec', composer: { scope: chatScope, text, mentions },
    experimental_rpcContract: queries, rpc: { document: () => 'missing' },
  })
  t.after(() => { slot.lifecycle.unmount(); return tab.onClose!(chatTab) })
  await slot.findByText('Could not change this review. Check the current draft.')
  assert.equal(slot.inspection.composer.text, text)
  assert.deepEqual(slot.inspection.composer.draft.mentions, mentions)
})

test('a renamed file with a changed quote permits handoff of the outdated origin', async t => {
  const tab = await documentTab()
  const fileId = 'c'.repeat(64)
  const slot = renderSlot(tab, chatTab, {
    experimental_rpcContract: queries, rpc: { document: () => ({ ...snapshot, fileId }) },
  })
  selectPassage((await slot.findByText(snapshot.source)).firstChild!)
  fireEvent.click(slot.getByRole('button', { name: 'Add to chat' }))
  fireEvent.input(slot.getByRole('textbox'), { target: { value: 'Original input' } })
  slot.lifecycle.unmount()
  const target = { ...props, params: { ...chatTab.params, path: 'openspec/specs/new/spec.md' } }
  const moved = renderSlot(tab, target, {
    pluginId: 'openspec', composer: { scope: chatScope }, experimental_rpcContract: queries,
    rpc: { document: () => ({ source: 'Gone', revision: 'd'.repeat(64), fileId }), updateSession: () => 'saved' },
  })
  t.after(async () => { moved.lifecycle.unmount(); await tab.onClose!(target); await tab.onClose!(chatTab) })
  await moved.findByDisplayValue('Original input')
  await act(async () => { fireEvent.click(moved.getByRole('button', { name: 'Add outdated quote to Chat' })) })
  const { draft } = moved.inspection.composer
  assert.equal(draft.mentions.length, 1)
  const [body] = draftReviews(draft, { ...chatScope, ...target.params })
  assert.equal(body.path, chatTab.params.path)
  assert.equal(body.movedTo, target.params.path)
  assert.equal(body.outdated, true)
  assert.equal(body.current, undefined)
})

test('fixed tab draws the registered review book at host size', async t => {
  const { tabs, icons } = await loadPluginApp(() => import('../src/app.ts'))
  const tab = tabs.find(item => item.availability === 'fixed')!
  assert.equal(tab.icon, 'openspec-review')
  const icon = icons.find(item => item.name === tab.icon)!
  const view = render(createElement(icon.component, { className: 'size-4' }))
  t.after(view.unmount)
  const svg = view.container.querySelector('svg')
  assert.ok(svg && svg.classList.contains('size-4'))
  assert.equal(svg.getAttribute('stroke'), 'currentColor')
})

test('standalone branding matches the checked book without the BB registry', async t => {
  const { default: manifest } = await import('../package.json', { with: { type: 'json' } })
  const asset = manifest.bb.branding.icon
  assert.match(asset, /^\.\/.*\.svg$/)
  const svg = await readFile(new URL('../' + asset, import.meta.url), 'utf8')
  const { book } = await import('../src/review.ts')
  const view = render(book())
  t.after(view.unmount)
  const assetPath = new window.DOMParser().parseFromString(svg, 'image/svg+xml')
    .querySelector('svg path')?.getAttribute('d')
  assert.ok(assetPath)
  assert.equal(assetPath, view.container.querySelector('svg path')?.getAttribute('d'))
})

test('catalog retains full names and visible focus with little space', async t => {
  const { tab } = await registration()
  const name = '長い仕様名'.repeat(30)
  const documents = [{ path: 'openspec/specs/' + name + '/spec.md', mtimeMs: 1 }]
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: { activation: () => 'detected', session: emptySession,
      catalog: () => ({ ...initial, documents, partial: false }) },
  })
  t.after(() => slot.lifecycle.unmount())
  const row = await slot.findByRole('button', { name })
  const attach = await slot.findByRole('button', { name: 'Include specification ' + name + ' in current session' })
  const selected = slot.getByRole('button', { name: 'All specs', pressed: true })
  assert.equal(row.title, name)
  assert.ok(selected.parentElement?.classList.contains('flex-wrap'))
  assert.match(selected.className, /aria-pressed:underline/)
  for (const control of [selected, row, attach, slot.getByRole('searchbox'), slot.getByRole('combobox')]) {
    control.focus()
    assert.ok(document.activeElement === control)
    assert.match(control.className, /focus-visible:outline-2/)
  }
})

test('release selection listeners on repeated document switches and unmount', async t => {
  const tab = await documentTab()
  // Let React install its own document listeners before counting viewer listeners.
  const slot = renderSlot(tab, { ...props, params: {} }, {
    experimental_rpcContract: queries, rpc: { document: () => snapshot },
  })
  const added = t.mock.method(document, 'addEventListener')
  const removed = t.mock.method(document, 'removeEventListener')
  const listeners = (calls: typeof added.mock.calls) =>
    calls.filter(call => call.arguments[0] === 'selectionchange').map(call => call.arguments[1])
  try {
    for (let i = 0; i < 16; i++) {
      const current = {
        ...props, threadId: 'viewer-' + i % 4,
        params: { ...params, path: `openspec/specs/item-${i}/spec.md` },
      }
      slot.lifecycle.rerender(createElement(tab.component, current))
      await slot.findByText(snapshot.source)
      assert.equal(listeners(added.mock.calls).length, i + 1)
      assert.equal(listeners(removed.mock.calls).length, i)
      await tab.onClose!(current)
    }
  } finally {
    slot.lifecycle.unmount()
  }
  const installed = listeners(added.mock.calls)
  const released = listeners(removed.mock.calls)
  assert.equal(installed.length, 16)
  assert.equal(released.length, 16)
  assert.ok(installed.every((listener, index) => listener === released[index]))
})

test('adding a pill preserves a final legacy line without a trailing newline', async t => {
  const { marker } = await import('../src/draft-review.ts')
  const { inline } = await import('../src/review-line.ts')
  const scope = { ...chatScope, ...chatTab.params }
  const [first] = draftReviews(await reviewDraft(), scope)
  const legacy = marker(first)
  const label = '@' + legacy.label
  const text = label + inline(first)
  const tab = await documentTab()
  const slot = renderSlot(tab, chatTab, {
    pluginId: 'openspec', experimental_rpcContract: queries,
    rpc: { document: () => snapshot, updateSession: () => 'saved' },
    composer: { scope: chatScope, text, mentions: [{ ...legacy, to: label.length }] },
  })
  t.after(() => { slot.lifecycle.unmount(); return tab.onClose!(chatTab) })
  const article = await slot.findByRole('article')
  selectPassage(article.querySelector('[data-review]')!.firstChild!)
  fireEvent.click(slot.getByRole('button', { name: 'Add to chat' }))
  await act(async () => { fireEvent.click(slot.getByRole('button', { name: 'Add' })) })
  const result = slot.inspection.composer.draft
  assert.ok(result.text.startsWith(text + '\n'))
  assert.equal(draftReviews(result, scope).length, 2)
})

test('file opener registers only the four document names', async () => {
  const { fileOpeners } = await loadPluginApp(() => import('../src/app.ts'))
  assert.equal(fileOpeners.length, 1)
  assert.deepEqual(fileOpeners[0].extensions, [])
  assert.deepEqual(fileOpeners[0].filenames, ['spec.md', 'proposal.md', 'design.md', 'tasks.md'])
})

const fileSource = { kind: 'workspace', threadId: 't1', environmentId: 'e1', projectId: 'p' } as const
const preview = { path: 'openspec/specs/a/spec.md', source: fileSource, Original: () => createElement('div', null, 'Original') }

async function fileOpener() {
  const { fileOpeners } = await loadPluginApp(() => import('../src/app.ts'))
  return fileOpeners[0]
}

test('file opener leaves unrelated paths and foreign sources to BB', async () => {
  const opener = await fileOpener()
  for (const props of [
    ...['docs/tasks.md', 'openspec/changes/archive/foo/tasks.md', 'nested/openspec/specs/a/spec.md',
      'openspec/specs/a/SPEC.md'].map(path => ({ ...preview, path })),
    ...[{ kind: 'host' as const }, { kind: 'thread-storage' as const }, { threadId: null }, { environmentId: null }]
      .map(source => ({ ...preview, source: { ...fileSource, ...source } })),
  ]) {
    const slot = renderSlot(opener, props)
    slot.getByText('Original')
    assert.deepEqual(slot.inspection.rpcCalls, [])
    slot.lifecycle.unmount()
  }
})

test('file opener withholds traversal without delegating to the preview', async t => {
  const slot = renderSlot(await fileOpener(), { ...preview, path: 'openspec/specs/../spec.md' })
  t.after(() => slot.lifecycle.unmount())
  slot.getByText('Document unavailable.')
  assert.deepEqual(slot.inspection.rpcCalls, [])
})

test('file opener withholds unverified documents without a fallback read', async () => {
  for (const resolveFile of [() => 'unavailable', () => { throw Error('private') }]) {
    const slot = renderSlot(await fileOpener(), preview, {
      experimental_rpcContract: queries, rpc: { resolveFile },
    })
    await waitFor(() => assert.equal(slot.container.textContent, 'Document unavailable.'))
    assert.deepEqual(slot.inspection.rpcCalls, [{ method: 'resolveFile', input: {
      threadId: 't1', environmentId: 'e1', projectId: 'p', path: preview.path,
    } }])
    slot.lifecycle.unmount()
  }
})

function filePanel(path = preview.path) {
  const tab = {
    key: 'preview' as string, title: 'spec.md', status: null, closable: true,
    detail: {
      kind: 'plugin', pluginId: 'openspec',
      tab: { id: 'file-opener:review', context: { kind: 'thread' }, availability: 'action' },
      params: { path, source: fileSource },
    },
  } as const
  return { open: true, selectedKey: tab.key as string, tabs: [tab] }
}

test('file opener hands canonical files and deltas to their catalog tabs before closing', async () => {
  for (const path of [preview.path, 'openspec/changes/cart/specs/a/spec.md']) {
    const slot = renderSlot(await fileOpener(), { ...preview, path }, {
      pluginId: 'openspec', experimental_panelTabs: filePanel(path),
      experimental_panel: { openTab: () => true, closeTab: () => true },
      experimental_rpcContract: queries, rpc: { resolveFile: () => initial.scopeId },
    })
    await waitFor(() => assert.equal(slot.inspection.experimental_panelCalls.length, 2))
    const [open, close] = slot.inspection.experimental_panelCalls
    assert.equal(open.method, 'openTab')
    const params = { scopeId: initial.scopeId, path }
    assert.deepEqual(open.options.params, params)
    assert.equal(open.options.key, JSON.stringify(params))
    assert.match(open.options.title!, path === preview.path ? /Specifications/ : /cart/)
    assert.deepEqual(close, { method: 'closeTab', key: 'preview' })
    slot.lifecycle.unmount()
  }
})

test('file opener routes individual change artifacts without mutating the session', async () => {
  for (const kind of ['proposal', 'design', 'tasks']) {
    const path = 'openspec/changes/only/' + kind + '.md'
    const slot = renderSlot(await fileOpener(), { ...preview, path }, {
      pluginId: 'openspec', experimental_panelTabs: filePanel(path),
      experimental_panel: { openTab: () => true, closeTab: () => true },
      experimental_rpcContract: queries, rpc: { resolveFile: () => initial.scopeId },
    })
    await waitFor(() => assert.equal(slot.inspection.experimental_panelCalls.length, 2))
    const [open] = slot.inspection.experimental_panelCalls
    assert.equal(open.method, 'openTab')
    assert.deepEqual(open.options.params, { scopeId: initial.scopeId, path })
    assert.deepEqual(slot.inspection.rpcCalls.map(call => call.method), ['resolveFile'])
    slot.lifecycle.unmount()
  }
})

test('file opener discards late results after preview replacement or closure', async () => {
  for (const action of ['replace', 'hide', 'close']) {
    const panel = filePanel()
    let complete!: (value: string) => void
    const pending = new Promise<string>(resolve => { complete = resolve })
    const slot = renderSlot(await fileOpener(), preview, {
      pluginId: 'openspec', experimental_panelTabs: panel,
      experimental_rpcContract: queries, rpc: { resolveFile: () => pending },
    })
    if (action === 'replace') {
      panel.selectedKey = 'new'
      panel.tabs = [{ ...panel.tabs[0], key: 'new' }]
    } else if (action === 'hide') panel.open = false
    else slot.lifecycle.unmount()
    await act(async () => complete(initial.scopeId))
    assert.deepEqual(slot.inspection.experimental_panelCalls, [])
    slot.lifecycle.unmount()
  }
})

test('file opener keeps the built-in preview on ambiguity, decline or refused cleanup', async () => {
  for (const action of ['ambiguous', 'decline', 'refuse']) {
    const panel = filePanel()
    const key = panel.selectedKey = action
    panel.tabs = [{ ...panel.tabs[0], key }]
    if (action === 'ambiguous') panel.tabs[0] = filePanel('docs/tasks.md').tabs[0]
    const opener = await fileOpener()
    const mount = () => renderSlot(opener, preview, {
      pluginId: 'openspec', experimental_panelTabs: panel,
      experimental_panel: { openTab: () => action === 'refuse', closeTab: () => false },
      experimental_rpcContract: queries, rpc: { resolveFile: () => initial.scopeId },
    })
    const slot = mount()
    await slot.findByText('Original')
    assert.deepEqual(slot.inspection.experimental_panelCalls.map(c => c.method),
      action === 'ambiguous' ? [] : action === 'decline' ? ['openTab'] : ['openTab', 'closeTab'])
    slot.lifecycle.unmount()
    if (action === 'refuse') {
      const again = mount()
      await again.findByText('Original')
      assert.deepEqual(again.inspection.experimental_panelCalls, [])
      again.lifecycle.unmount()
    }
  }
})

test('file opener never closes a tab that changed ownership during handoff', async () => {
  const panel = filePanel()
  const slot = renderSlot(await fileOpener(), preview, {
    pluginId: 'openspec', experimental_panelTabs: panel,
    experimental_panel: { openTab() {
      panel.tabs = filePanel('openspec/specs/other/spec.md').tabs
      return true
    } },
    experimental_rpcContract: queries, rpc: { resolveFile: () => initial.scopeId },
  })
  await act(async () => {})
  assert.deepEqual(slot.inspection.experimental_panelCalls.map(c => c.method), ['openTab'])
  slot.lifecycle.unmount()
})

test('file opener forwards a fresh line request on each return to the same reader', async t => {
  const tab = await documentTab()
  const file = { path: preview.path, scopeId: initial.scopeId }
  const input = { ...props, params: file }
  t.after(() => tab.onClose!(input))
  const reader = () => renderSlot(tab, input, {
    experimental_rpcContract: queries,
    rpc: { document: () => ({ ...snapshot, source: '# One\nFirst\n# Two\nSecond' }) },
  })
  for (let visit = 0; visit < 3; visit++) {
    if (visit) {
      const slot = renderSlot(await fileOpener(), {
        ...preview, experimental_lineRange: { startLineNumber: 4, endLineNumber: 4 },
      }, {
        pluginId: 'openspec', experimental_panelTabs: filePanel(),
        experimental_panel: { openTab: () => true, closeTab: () => true },
        experimental_rpcContract: queries, rpc: { resolveFile: () => initial.scopeId },
      })
      await waitFor(() => assert.equal(slot.inspection.experimental_panelCalls.length, 2))
      slot.lifecycle.unmount()
    }
    const view = reader()
    const article = await view.findByRole('article')
    const sections = article.querySelectorAll('details')
    assert.equal(sections[0].open, !visit)
    assert.equal(sections[1].open, true)
    if (!visit) {
      selectPassage(article.querySelector('p span')!.firstChild!)
      fireEvent.click(view.getByRole('button', { name: 'Add to chat' }))
      fireEvent.input(view.getByRole('textbox'), { target: { value: 'Keep my note' } })
      fireEvent.click(view.getByRole('button', { name: 'Keep locally' }))
    } else view.getByText('Keep my note')
    sections.forEach(section => { section.open = false })
    view.lifecycle.unmount()
  }
})

test('file opener uses only the last requested lines while verification is pending', async t => {
  let complete!: (value: string) => void
  const pending = new Promise<string>(resolve => { complete = resolve })
  const request = (line: number) => ({
    ...preview, experimental_lineRange: { startLineNumber: line, endLineNumber: line },
  })
  const slot = renderSlot(await fileOpener(), request(99), {
    pluginId: 'openspec', experimental_panelTabs: filePanel(),
    experimental_panel: { openTab: () => true, closeTab: () => true },
    experimental_rpcContract: queries, rpc: { resolveFile: () => pending },
  })
  slot.lifecycle.rerender(createElement((await fileOpener()).component, request(2)))
  await act(async () => complete(initial.scopeId))
  assert.equal(slot.inspection.experimental_panelCalls.length, 2)
  slot.lifecycle.unmount()
  const file = { ...props, params: { scopeId: initial.scopeId, path: preview.path } }
  const tab = await documentTab()
  const view = renderSlot(tab, file, {
    experimental_rpcContract: queries, rpc: { document: () => ({ ...snapshot, source: '# One\nTarget' }) },
  })
  t.after(() => view.lifecycle.unmount())
  t.after(() => tab.onClose!(file))
  await view.findByRole('article')
  assert.equal(view.queryByText('The requested lines are unavailable.'), null)
})
