import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { experimental_createHostEntryHarness } from '@get-bb/plugin-sdk/testing/host'
import entry from '../src/host.ts'
import type { ExperimentalTabRegistration, ExperimentalThreadTabProps } from '@get-bb/plugin-sdk/app'
import { loadPluginApp, renderSlot } from '@get-bb/plugin-sdk/testing/app'
import { createElement } from 'react'
import { JSDOM } from 'jsdom'
import { act, fireEvent, waitFor } from '@testing-library/react'
import { queries } from '../src/activation.ts'

const dom = new JSDOM()
Object.assign(globalThis, { window: dom.window, document: dom.window.document })
after(() => dom.window.close())

const empty = 'No supported documents. Add an active change or a specification under the openspec directory.'
const initial = {
  scopeId: 'a'.repeat(64), storageError: false,
  navigation: { view: 'current', sort: 'newest', collapsed: [] },
}
const props = { threadId: 't1', environment: { id: 'e1' } }

async function registration() {
  const { tabs } = await loadPluginApp(() => import('../src/app.ts'))
  assert.equal(tabs.length, 1)
  const tab = tabs[0]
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

test('refresh while hidden, recover after errors and stop polling on unmount', async t => {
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
    await act(async () => t.mock.timers.tick(5000))
    await slot.findByText(expected)
  }
  try {
    await slot.findByText('No OpenSpec workspace detected.')
    slot.getByText('hidden')
    await mkdir(join(root, 'openspec', 'specs'), { recursive: true })
    await refresh('visible')
    offline = true
    await refresh('hidden')
    offline = false
    await refresh('visible')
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
    rpc: { activation: () => 'detected', catalog: async () => {
      await listing
      return { ...initial, documents: [], partial: false }
    } },
  })
  t.after(() => slot.lifecycle.unmount())
  await slot.findByText('Loading specs…')
  assert.equal(slot.getByRole('status').textContent, 'Loading specs…')
  await act(async () => finish())
  await slot.findByText(empty)
  slot.getByRole('heading', { name: 'All specs' })
})

test('browse the native hierarchy and collapse every level without document actions', async t => {
  const { tab } = await registration()
  const name = 'update-checkout-process'
  const documents = [
    'tasks.md', 'design.md', 'proposal.md', 'specs/cart/menu/spec.md',
  ].map(file => ({ path: `openspec/changes/${name}/${file}`, mtimeMs: 1 }))
  documents.push({ path: 'openspec/specs/store/menu/spec.md', mtimeMs: 2 })
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: { activation: () => 'detected', catalog: () => ({ ...initial, documents, partial: false }),
      saveNavigation: () => 'saved' },
  })
  t.after(() => slot.lifecycle.unmount())
  await slot.findByText('store/menu')
  const button = (name: string) => slot.getByRole('button', { name })
  const toggle = (name: string) => act(() => button(name).click())
  const group = button(name)
  assert.equal(group.title, name)
  group.focus()
  assert.equal(document.activeElement, group)
  assert.equal(group.parentElement?.textContent, name + 'ProposalDesignTasksSpecscart/menu')
  const icons = new Set<string>()
  for (const label of ['Proposal', 'Design', 'Tasks', 'cart/menu', 'store/menu']) {
    const row = slot.getByTitle(label)
    assert.equal(row.closest('a,button'), null)
    const icon = row.querySelector('[data-icon]')?.getAttribute('data-icon')
    assert.ok(icon)
    icons.add(icon)
  }
  assert.equal(icons.size, 5)
  toggle('Specs')
  assert.equal(slot.queryByText('cart/menu'), null)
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
      rpc: { activation: () => 'detected', catalog: () => ({ ...initial, documents, partial: true }) },
    })
    try {
      await slot.findByText('Some entries could not be checked. The list may be incomplete.')
      assert.equal(slot.queryByText(empty), null)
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
    rpc: { activation: () => 'detected', catalog: async input => {
      const { threadId } = queries.catalog.input.parse(input)
      if (threadId === 'other') await late
      else if (failed) throw new Error('private data')
      return { ...initial, documents: [{ path: `openspec/specs/${threadId}/spec.md`, mtimeMs: 1 }], partial: false }
    } },
  })
  t.after(() => slot.lifecycle.unmount())
  await slot.findByText('t1')
  slot.lifecycle.rerender(createElement(tab.component, { ...props, threadId: 'other' }))
  assert.equal(slot.queryByText('t1'), null)
  await slot.findByText('Loading specs…')
  failed = true
  slot.lifecycle.rerender(createElement(tab.component, props))
  assert.equal(slot.queryByText('t1'), null)
  await slot.findByText('OpenSpec is unavailable.')
  await act(async () => finish())
  assert.equal(slot.queryByText('t1'), null)
  assert.equal(slot.queryByText('other'), null)
  assert.equal(slot.queryByText(/private data/), null)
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
    rpc: { activation: () => 'detected', catalog: () => inventory, saveNavigation: () => 'saved' },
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
    assert.equal(slot.queryByText('Design'), null)
  }
})

test('search expands matches temporarily and clearing restores nested disclosure', async t => {
  const { tab } = await registration()
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: { activation: () => 'detected', catalog: () => inventory, saveNavigation: () => 'saved' },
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
  assert.equal(slot.queryByText('Design'), null)
  toggle('Collapse all')
  search('edit')
  slot.getByText('cart')
  slot.getByText('Design')
  search('nothing')
  assert.equal(slot.getByRole('status').textContent, 'No matching specs.')
  search(' ')
  slot.getByText('alpha')
  assert.equal(slot.queryByText('edit'), null)
  toggle('Changes')
  slot.getByText('Design')
  assert.equal(slot.queryByText('cart'), null)
})

test('returning to the tab restores choices without saving search or replacing the preferred view', async t => {
  const { tab } = await registration()
  const writes: unknown[] = []
  let navigation = { view: 'current', sort: 'oldest', collapsed: ['change/edit'] }
  const open = () => renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: {
      activation: () => 'detected',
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
    first.getByRole('heading', { name: 'All specs' })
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
  assert.equal(next.queryByText('cart'), null)
  assert.equal(next.queryByText('omega'), null)
})

test('storage warnings preserve local navigation and clear after a successful retry', async t => {
  const { tab } = await registration()
  let failed = false
  const slot = renderSlot(tab, props, {
    experimental_rpcContract: queries,
    rpc: {
      activation: () => 'detected',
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
      activation: () => 'detected',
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
