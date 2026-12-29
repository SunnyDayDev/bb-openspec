import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { completion, scope, setup } from './server-fixture.ts'
import { JSDOM } from 'jsdom'
import type { ExperimentalTabRegistration } from '@get-bb/plugin-sdk/app'
import { queries } from '../src/activation.ts'
import { filterCatalog, groupCatalog } from '../src/catalog.ts'

const path = 'openspec/specs/reader/spec.md'

async function seed(root: string) {
  async function put(file: string, source: string) {
    await mkdir(join(root, file, '..'), { recursive: true })
    await writeFile(join(root, file), source)
  }
  const paragraph = 'The reader SHALL display **text**. ' + 'Keep the current selection. '.repeat(34) + '\n\n'
  const body = Array.from({ length: 20 }, (_, i) =>
    `### Requirement: Reading ${i}\n\n${paragraph.repeat(10)}`).join('')
  const end = '\n\nEnd of specification.'
  const source = body.padEnd(200_000 - end.length, 'x') + end
  assert.equal(Buffer.byteLength(source), 200_000)
  await put(path, source)
  for (let i = 1; i < 400; i++) await put(`openspec/specs/item-${i}/spec.md`, 'Review me')
  for (let i = 0; i < 25; i++) {
    const change = `openspec/changes/edit-${i}`
    for (const file of ['proposal.md', 'design.md', 'specs/cart/spec.md']) await put(`${change}/${file}`, '# Edit')
    await put(`${change}/tasks.md`, '- [x] First\n- [ ] Second')
  }
}

async function viewer(t: TestContext) {
  const dom = new JSDOM()
  t.after(() => dom.window.close())
  Object.assign(globalThis, { window: dom.window, document: dom.window.document })
  const { act, fireEvent, waitFor } = await import('@testing-library/react')
  // Keep the SDK query cache on Node timers as in the tab tests.
  Reflect.deleteProperty(globalThis, 'window')
  const { loadPluginApp, renderSlot } = await import('@get-bb/plugin-sdk/testing/app')
  Object.assign(globalThis, { window: dom.window })
  const { tabs } = await loadPluginApp(() => import('../src/app.ts'))
  const tab = tabs.find(tab => tab.id === 'document') as Extract<ExperimentalTabRegistration,
    { availability: 'action', context: { kind: 'thread' } }>
  return { tab, renderSlot, act, fireEvent, waitFor }
}

// Opt in explicitly. Only correctness assertions gate the run.
test('local budgets', async t => {
  const root = await mkdtemp(join(tmpdir(), 'budgets-'))
  t.after(() => rm(root, { force: true, recursive: true }))
  const fixture = setup(t, undefined, true)
  Object.assign(fixture.environment, { path: root })
  async function measure<T>(name: string, target: number, run: () => T | Promise<T>) {
    const start = performance.now()
    const value = await run()
    const elapsed = performance.now() - start
    t.diagnostic(`${name} ${elapsed.toFixed(2)} ms / ${target} ms (${elapsed <= target ? 'within' : 'over'})`)
    return value
  }

  await seed(root)
  assert.equal(await measure('Detection', 200, fixture.query), 'detected')
  const { scopeId, view } = await measure('Catalog', 1000, async () => {
    const result = queries.catalog.output.parse(await fixture.catalog())
    assert.ok(result !== 'unavailable' && !result.partial)
    return { scopeId: result.scopeId, view: groupCatalog(result.documents) }
  })
  assert.equal(view.specifications.length, 400)
  assert.equal(view.changes.length, 25)
  assert.ok(view.changes.every(group => group.artifacts.length === 3 && group.specs.length === 1 &&
    group.progress?.done === 1 && group.progress.total === 2))
  const found = await measure('Search', 100, () => filterCatalog(view, 'READER'))
  assert.equal(found.specifications.length, 1)
  assert.equal(found.specifications[0].path, path)
  assert.equal(found.changes.length, 0)

  const { tab, renderSlot, act, fireEvent, waitFor } = await viewer(t)
  const { behavior, inspection } = fixture.harness
  let complete!: (result: string) => void
  const updated = new Promise<string>(resolve => { complete = resolve })
  const mount = (path: string) => renderSlot(tab, {
    threadId: scope.threadId, environment: { id: scope.environmentId }, params: { scopeId, path },
  }, {
    experimental_rpcContract: queries,
    pluginId: 'openspec',
    composer: { scope: { kind: 'thread', ...scope, projectId: fixture.thread.projectId } },
    rpc: {
      document: async input => queries.document.output.parse(await behavior.callRpc('document', input)),
      updateSession: async input => {
        const result = queries.updateSession.output.parse(await behavior.callRpc('updateSession', input))
        complete(result)
        return result
      },
    },
  })
  const documentReads = () => fixture.calls.filter(call => call.method === 'document').length
  assert.equal(documentReads(), 0)
  async function open(label: string, target: number) {
    let slot: ReturnType<typeof mount> | undefined
    try {
      await measure(label, target, async () => {
        slot = mount(path)
        await waitFor(() => assert.ok(document.querySelector('article')))
      })
      assert.ok(document.querySelector('article')!.textContent.endsWith('End of specification.'))
    } finally {
      slot?.lifecycle.unmount()
    }
  }
  await open('Open', 500)
  assert.equal(documentReads(), 1)
  await open('Warm reopen', 100)
  assert.equal(documentReads(), 2)

  const rows = [completion(1, { changes: [{ path, kind: 'update' }] })]
  inspection.sdk.stub('threads.events.list', ({ afterSeq = 0 }: { afterSeq?: number }) =>
    rows.filter(row => row.seq > afterSeq))
  const session = await measure('Event to membership', 2000, async () => {
    await behavior.emitThreadEvent('experimental_thread.events', { thread: fixture.thread, sequence: 1 })
    assert.deepEqual(inspection.experimental_rpcInvalidations, [queries.session.tags({ scopeId })])
    return behavior.callRpc('session', { ...scope, scopeId })
  })
  assert.deepEqual(session, { members: [path], touched: [path] })

  const small = 'openspec/specs/item-1/spec.md'
  const slot = mount(small)
  t.after(() => slot.lifecycle.unmount())
  const selection = (await slot.findByText('Review me')).firstChild!
  document.getSelection()!.setBaseAndExtent(selection, 0, selection, 9)
  fireEvent(document, new window.Event('selectionchange'))
  fireEvent.click(slot.getByRole('button', { name: 'Add to Chat…' }))
  const confirm = slot.getByRole('button', { name: 'Add to Chat' })
  await measure('Mention', 300, async () => {
    await act(async () => {
      fireEvent.click(confirm)
      assert.equal(await updated, 'saved')
    })
  })
  const { draft, submits } = slot.inspection.composer
  assert.equal(draft.mentions.length, 1)
  assert.ok(draft.text.includes('Review me'))
  assert.equal(submits.length, 0)

  const input = { ...scope, scopeId, path: small }
  const stop = behavior.experimental_watchRpc('document', { input })
  t.after(stop)
  await new Promise(resolve => setImmediate(resolve))
  const watch = fixture.calls.at(-1)
  assert.equal(watch?.method, 'watch')
  const { id } = watch.input as { id: string }
  const events = inspection.experimental_rpcInvalidations
  await writeFile(join(root, small), 'New revision')
  const start = events.length
  await measure('Signal to refresh', 1000, async () => {
    await behavior.experimental_emitHostSignal(fixture.environment.hostId, 'files', {
      id, kind: 'changed', paths: [small],
    })
    assert.deepEqual(events.slice(start), [queries.document.tags(input)])
    await slot.behavior.experimental_invalidateRpc(events[start])
    await slot.findByText('New revision')
  })
  t.diagnostic(`Node ${process.version} ${process.platform}/${process.arch}, peak RSS ${process.resourceUsage().maxRSS} KiB`)
})
