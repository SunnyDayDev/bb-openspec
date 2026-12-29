import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import type { ExperimentalTabRegistration, ExperimentalThreadTabProps } from '@get-bb/plugin-sdk/app'
import { loadPluginApp, renderSlot } from '@get-bb/plugin-sdk/testing/app'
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
