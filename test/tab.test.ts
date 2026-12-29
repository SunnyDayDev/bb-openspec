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
import { act } from '@testing-library/react'
import { queries } from '../src/activation.ts'

const dom = new JSDOM()
Object.assign(globalThis, { window: dom.window, document: dom.window.document })
after(() => dom.window.close())

const props = { threadId: 't1', environment: { id: 'e1' } }

async function registration() {
  const { tabs } = await loadPluginApp(() => import('../src/app.ts'))
  assert.equal(tabs.length, 1)
  const tab = tabs[0]
  assert.deepEqual(tab.context, { kind: 'thread' })
  assert.equal(tab.availability, 'fixed')
  assert.equal(tab.title, 'OpenSpec')
  assert.ok(tab.useVisible)
  return tab as Extract<ExperimentalTabRegistration, { availability: 'fixed', context: { kind: 'thread' } }>
}

test('the fixed tab is hidden until its thread workspace qualifies', async () => {
  const tab = await registration()
  function Visibility(props: ExperimentalThreadTabProps) {
    return tab.useVisible!(props) ? 'visible' : 'hidden'
  }
  for (const result of ['empty', 'detected', 'absent', 'unavailable'] as const) {
    let complete!: (value: typeof result) => void
    const pending = new Promise<typeof result>(resolve => { complete = resolve })
    const slot = renderSlot({ component: Visibility }, props, {
      experimental_rpcContract: queries,
      rpc: { activation: () => pending },
    })
    try {
      assert.equal(slot.container.textContent, 'hidden')
      await act(async () => {
        complete(result)
        await new Promise(resolve => setTimeout(resolve, 10))
      })
      assert.equal(slot.container.textContent, ['empty', 'detected'].includes(result) ? 'visible' : 'hidden')
      assert.deepEqual(slot.inspection.rpcCalls, [
        { method: 'activation', input: { threadId: 't1', environmentId: 'e1' } },
      ])
    } finally {
      slot.lifecycle.unmount()
    }
  }
})

test('the panel announces loading, unavailable, empty and detected states', async () => {
  const tab = await registration()
  for (const [result, message] of [
    ['unavailable', 'OpenSpec is unavailable.'],
    ['empty', 'No entries in specs or changes.'],
    ['detected', 'OpenSpec detected.'],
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
  const tab = await registration()
  const root = await mkdtemp(join(tmpdir(), 'live-'))
  t.after(() => rm(root, { force: true, recursive: true }))
  const host = experimental_createHostEntryHarness(entry)
  t.after(() => host.experimental_dispose())
  let offline = false
  const slot = renderSlot({
    component: () => createElement('div', null,
      createElement('span', null, tab.useVisible!(props) ? 'visible' : 'hidden'),
      createElement(tab.component, props),
    ),
  }, {}, {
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
  const tab = await registration()
  function Surface(p: ExperimentalThreadTabProps) {
    return createElement('div', null,
      createElement('span', null, tab.useVisible!(p) ? 'visible' : 'hidden'),
      createElement(tab.component, p),
    )
  }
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
