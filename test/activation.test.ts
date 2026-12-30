import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { chmod, copyFile, mkdir, mkdtemp, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import plugin from '../src/server.ts'
import { destination } from '../src/document-link.ts'
import { setup, scope, completion } from './server-fixture.ts'

test('probe the explicit host and primary worktree, excluding additional paths', async t => {
  const { calls, query } = setup(t)
  assert.equal(await query(), 'empty')
  assert.deepEqual(calls, [{ method: 'probe', hostId: 'remote', input: { root: '/linked' } }])
})

test('reject forged inputs and stale, incomplete or unready contexts', async t => {
  const { query, calls, environment } = setup(t)
  for (const input of [{ ...scope, root: '/main' }, { ...scope, hostId: 'other' }, null]) {
    await assert.rejects(query(input), { code: 'invalid_input' })
  }
  assert.equal(await query({ ...scope, environmentId: 'other' }), 'unavailable')
  assert.equal(await query({ ...scope, threadId: 'other' }), 'unavailable')
  for (const invalid of [
    { status: 'creating' }, { hostLifecycle: 'removed' }, { lifecycle: { phase: 'retiring' } },
    { hostId: ' ' }, { path: null }, { id: 'other' }, { projectId: 'other' },
  ]) {
    const saved = { ...environment }
    Object.assign(environment, invalid)
    assert.equal(await query(), 'unavailable')
    Object.assign(environment, saved)
  }
  assert.deepEqual(calls, [])
})

test('discard responses after the environment moves during a probe', async t => {
  const { query, environment } = setup(t, () => { Object.assign(environment, { path: '/other' }) })
  assert.equal(await query(), 'unavailable')
})

test('host failures are unavailable without private diagnostics', async t => {
  const { query } = setup(t, () => { throw new Error('denied /private/path') })
  assert.equal(await query(), 'unavailable')
})

test('catalog accepts only a verified thread context on its primary host', async t => {
  const { calls, catalog } = setup(t)
  const result = await catalog() as { documents: unknown[], partial: boolean }
  assert.deepEqual(result.documents, [])
  assert.equal(result.partial, false)
  await assert.rejects(catalog({ ...scope, path: '/main' }), { code: 'invalid_input' })
  assert.equal(await catalog({ ...scope, environmentId: 'other' }), 'unavailable')
  assert.deepEqual(calls, [{ method: 'catalog', hostId: 'remote', input: { identities: true, root: '/linked' } }])
})

test('discard catalogs after a host switch or a failed call', async t => {
  const { catalog, environment } = setup(t, () => { Object.assign(environment, { hostId: 'other' }) })
  assert.equal(await catalog(), 'unavailable')
  const offline = setup(t, () => { throw new Error('private details') })
  assert.equal(await offline.catalog(), 'unavailable')
})

const choices = { view: 'all', sort: 'oldest', collapsed: ['changes', 'specs/cart'] }

test('global defaults apply on first use while scoped choices win independently', async t => {
  const { harness, environment, bb, catalog } = setup(t)
  const open = () => catalog() as Promise<{ scopeId: string, navigation: unknown, storageError: boolean }>
  await harness.behavior.setSettings({ defaultView: 'all', defaultSort: 'name' })
  const { scopeId, navigation } = await open()
  assert.deepEqual(navigation, { view: 'all', sort: 'name', collapsed: [] })
  await bb.storage.kv.set(scopeId, { ...choices, sort: 'invalid' })
  await harness.behavior.setSettings({ defaultView: 'current', defaultSort: 'reverseName' })
  assert.deepEqual((await open()).navigation, { ...choices, sort: 'reverseName' })
  Object.assign(environment, { path: '/other' })
  const fresh = { view: 'current', sort: 'reverseName', collapsed: [] }
  assert.deepEqual((await open()).navigation, fresh)
  t.mock.method(bb.storage.kv, 'get', async () => { throw new Error('private') })
  const failed = await open()
  assert.equal(failed.storageError, true)
  assert.deepEqual(failed.navigation, fresh)
})

test('catalog restores saved navigation across plugin reloads without disclosing the root', async t => {
  const { harness, catalog } = setup(t)
  const first = await catalog() as { scopeId: string, navigation: unknown }
  assert.deepEqual(first.navigation, { view: 'current', sort: 'newest', collapsed: [] })
  assert.ok(first.scopeId && !first.scopeId.includes('/linked'))
  const update = { ...scope, scopeId: first.scopeId, navigation: choices }
  assert.equal(await harness.behavior.callRpc('saveNavigation', update), 'saved')
  const restarted = await harness.lifecycle.reload(plugin)
  t.after(() => restarted.harness.lifecycle.dispose())
  assert.deepEqual(await restarted.harness.behavior.callRpc('catalog', scope), { ...first, navigation: choices })
})

test('reject stale scope writes, extra fields and invalid navigation', async t => {
  const { harness, environment, catalog } = setup(t)
  const { scopeId } = await catalog() as { scopeId: string }
  const update = { ...scope, scopeId, navigation: choices }
  const save = (input: unknown) => harness.behavior.callRpc('saveNavigation', input)
  for (const invalid of [{ root: '/elsewhere' }, { navigation: { ...choices, sort: 'bad' } },
    { navigation: { ...choices, query: 'private' } }]) {
    await assert.rejects(save({ ...update, ...invalid }), { code: 'invalid_input' })
  }
  for (const change of [{ path: '/other' }, { hostId: 'other' }]) {
    const original = { ...environment }
    Object.assign(environment, change)
    assert.equal(await save(update), 'unavailable')
    const result = await catalog() as { scopeId: string, navigation: unknown }
    assert.notEqual(result.scopeId, scopeId)
    assert.notDeepEqual(result.navigation, choices)
    Object.assign(environment, original)
  }
  assert.equal(await save({ ...update, threadId: 'wrong' }), 'unavailable')
})

test('storage failures leave a usable catalog and return only generic signals', async t => {
  const { bb, harness, catalog } = setup(t)
  const fail = async () => { throw new Error('private storage detail') }
  t.mock.method(bb.storage.kv, 'get', fail)
  t.mock.method(bb.storage.kv, 'set', fail)
  const result = await catalog() as { scopeId: string, storageError: boolean, navigation: unknown }
  assert.equal(result.storageError, true)
  assert.deepEqual(result.navigation, { view: 'current', sort: 'newest', collapsed: [] })
  assert.equal(await harness.behavior.callRpc('saveNavigation', {
    ...scope, scopeId: result.scopeId, navigation: choices,
  }), 'unavailable')
})

test('rapid updates persist in request order even when the first write stalls', async t => {
  const { bb, harness, catalog } = setup(t)
  const { scopeId } = await catalog() as { scopeId: string }
  const save = (sort: string) => harness.behavior.callRpc('saveNavigation', {
    ...scope, scopeId, navigation: { ...choices, sort },
  })
  const store = bb.storage.kv.set.bind(bb.storage.kv)
  let resume!: () => void
  const pause = new Promise<void>(resolve => { resume = resolve })
  t.mock.method(bb.storage.kv, 'set', async (key: string, value: typeof choices) => {
    if (value.sort === 'name') await pause
    await store(key, value)
  })
  const first = save('name')
  const last = save('oldest')
  await new Promise(resolve => setImmediate(resolve))
  resume()
  assert.deepEqual(await Promise.all([first, last]), ['saved', 'saved'])
  assert.deepEqual((await catalog() as { navigation: unknown }).navigation, choices)
})

test('read only the catalog scope and discard results on workspace changes', async t => {
  let move = false
  const { harness, environment, calls, catalog } = setup(t, () => {
    if (move) Object.assign(environment, { path: '/different' })
  })
  const { scopeId } = await catalog() as { scopeId: string }
  const path = 'openspec/changes/shop/tasks.md'
  const read = (extra = {}) => harness.behavior.callRpc('document', { ...scope, path, scopeId, ...extra })
  assert.deepEqual(await read(), { source: 'body', revision: 'a'.repeat(64) })
  assert.deepEqual(calls.at(-1), { hostId: 'remote', method: 'document', input: { root: '/linked', path } })
  await assert.rejects(read({ root: '/main' }), { code: 'invalid_input' })
  await assert.rejects(read({ path: '../spec.md' }), { code: 'invalid_input' })
  assert.equal(await read({ scopeId: '0'.repeat(64) }), 'unavailable')
  assert.equal(calls.length, 2)
  move = true
  assert.equal(await read(), 'unavailable')
  assert.equal(await read(), 'unavailable')
  assert.equal(calls.length, 3)
})

test('a relative link grants no access through a symlink and leaves no private diagnostics', async t => {
  const { environment, catalog, harness, bb } = setup(t, undefined, true)
  const base = await mkdtemp(join(tmpdir(), 'reference-'))
  t.after(() => rm(base, { force: true, recursive: true }))
  const root = join(base, 'workspace')
  Object.assign(environment, { path: root })
  const current = 'openspec/specs/one/spec.md'
  const link = '../other/spec.md'
  const target = destination(current, link)
  assert.ok(target?.path)
  await mkdir(join(root, 'openspec/specs/one'), { recursive: true })
  await writeFile(join(root, current), '[Other](' + link + ')')
  const other = join(root, 'openspec/specs/other')
  await mkdir(other)
  const source = 'private document contents'
  await writeFile(join(root, target.path), source)
  const inventory = await catalog() as { scopeId: string }
  const input = { ...scope, scopeId: inventory.scopeId, path: target.path }
  const read = () => harness.behavior.callRpc('document', input)
  assert.equal((await read() as { source: string }).source, source)
  await rename(other, join(base, 'external'))
  await symlink(join(base, 'external'), other)
  assert.equal(await read(), 'unavailable')
  assert.equal(await harness.behavior.callRpc('updateSession', { ...input, action: 'review' }), 'unavailable')
  assert.equal(await readFile(join(base, 'external/spec.md'), 'utf8'), source)
  assert.deepEqual(harness.inspection.logEntries, [])
  const stored = []
  for (const key of await bb.storage.kv.list('')) stored.push([key, await bb.storage.kv.get(key)])
  const metadata = JSON.stringify([inventory, stored])
  assert.ok(!metadata.includes(base) && !metadata.includes(source))
})

const settle = () => new Promise(resolve => setImmediate(resolve))

test('only confirmed monitoring can interrupt a pending document read', async t => {
  let reading!: AbortSignal
  let complete!: () => void
  const { calls, catalog, harness, watcher } = setup(t, undefined, false, signal => {
    reading = signal
    return new Promise(resolve => { complete = () => resolve('missing') })
  })
  let confirm!: () => void
  watcher.start = () => new Promise(resolve => { confirm = () => resolve(true) })
  const { behavior, inspection } = harness
  const { scopeId } = await catalog() as { scopeId: string }
  const input = { ...scope, scopeId, path: 'openspec/specs/name/spec.md' }
  const stop = behavior.experimental_watchRpc('document', { input })
  await settle()
  const { input: { id } } = calls[1] as { input: { id: string } }
  const notify = () => behavior.experimental_emitHostSignal('remote', 'files', { id, kind: 'rescan-required' })
  const read = behavior.callRpc('document', input)
  await settle()
  await notify()
  assert.equal(reading.aborted, false)
  assert.equal(inspection.experimental_rpcInvalidations.length, 0)
  confirm()
  await settle()
  assert.equal(inspection.experimental_rpcInvalidations.length, 1)
  await notify()
  assert.equal(reading.aborted, true)
  complete()
  assert.equal(await read, 'unavailable')
  stop()
})

test('a late registration after unwatch cannot refresh a replacement observer', async t => {
  const { calls, harness, watcher } = setup(t)
  let finish!: () => void
  watcher.start = () => new Promise(resolve => { finish = () => resolve(true) })
  const { behavior, inspection } = harness
  const watch = () => behavior.experimental_watchRpc('activation', { input: scope })
  const stop = watch()
  await settle()
  const { input: { id } } = calls[0] as { input: { id: string } }
  stop()
  await settle()
  assert.deepEqual(calls[1], { method: 'unwatch', input: { id }, hostId: 'remote' })
  watcher.start = async () => true
  const stopNext = watch()
  await settle()
  const { input: { id: next } } = calls[2] as { input: { id: string } }
  finish()
  await settle()
  const notify = (id: string) => behavior.experimental_emitHostSignal('remote', 'files', { id, kind: 'rescan-required' })
  await notify(id)
  assert.equal(inspection.experimental_rpcInvalidations.length, 1)
  await notify(next)
  assert.equal(inspection.experimental_rpcInvalidations.length, 2)
  stopNext()
  await settle()
  assert.deepEqual(calls.at(-1), { method: 'unwatch', input: { id: next }, hostId: 'remote' })
})

test('declined or failed monitoring stays silent and allows a fresh check', async t => {
  for (const failed of [false, true]) {
    const { watcher, calls, harness, query } = setup(t)
    watcher.start = async () => {
      if (failed) throw new Error('private host details')
      return false
    }
    const { behavior, inspection } = harness
    const stop = behavior.experimental_watchRpc('activation', { input: scope })
    await settle()
    const { input: { id } } = calls[0] as { input: { id: string } }
    await behavior.experimental_emitHostSignal('remote', 'files', { id, kind: 'watch-error' })
    assert.equal(inspection.experimental_rpcInvalidations.length, 1)
    stop()
    await settle()
    assert.deepEqual(calls.slice(1), failed ? [{ method: 'unwatch', input: { id }, hostId: 'remote' }] : [])
    assert.equal(await query(), 'empty')
  }
})

test('release the original watch when project, host or worktree changes during startup', async t => {
  for (const change of [{ projectId: 'other' }, { hostId: 'next' }, { path: '/next' }]) {
    const { watcher, calls, harness, environment, thread, query } = setup(t)
    watcher.start = async () => {
      if (change.projectId) Object.assign(thread, change)
      Object.assign(environment, change)
      return true
    }
    const { behavior, inspection } = harness
    const stop = behavior.experimental_watchRpc('activation', { input: scope })
    await settle()
    const { input: { id } } = calls[0] as { input: { id: string } }
    assert.deepEqual(calls, [
      { method: 'watch', input: { id, root: '/linked' }, hostId: 'remote' },
      { method: 'unwatch', input: { id }, hostId: 'remote' },
    ])
    await behavior.experimental_emitHostSignal('remote', 'files', { id, kind: 'rescan-required' })
    assert.equal(inspection.experimental_rpcInvalidations.length, 1)
    assert.equal(await query(), 'empty')
    assert.deepEqual(calls.at(-1), { method: 'probe', input: { root: environment.path }, hostId: environment.hostId })
    stop()
    await settle()
    assert.equal(calls.length, 3)
  }
})

test('watch only verified reads and invalidate on authenticated events until the last release', async t => {
  const { calls, harness } = setup(t)
  const { behavior, inspection } = harness
  const watch = (input = scope) => behavior.experimental_watchRpc('activation', { input })
  watch({ ...scope, threadId: 'other' })()
  const stop = watch()
  const last = watch()
  await settle()
  const { input: { id } } = calls[0] as { input: { id: string } }
  assert.deepEqual(calls, [{ method: 'watch', input: { root: '/linked', id }, hostId: 'remote' }])
  const events = inspection.experimental_rpcInvalidations
  assert.equal(events.length, 1)
  stop()
  const payload = { id, kind: 'changed', paths: ['openspec/config.yml'] }
  await behavior.experimental_emitHostSignal('other', 'files', payload)
  assert.equal(events.length, 1)
  await behavior.experimental_emitHostSignal('remote', 'files', payload)
  assert.deepEqual(events, [events[0], events[0]])
  last()
  await settle()
  assert.deepEqual(calls.at(-1), { method: 'unwatch', input: { id }, hostId: 'remote' })
  await behavior.experimental_emitHostSignal('remote', 'files', payload)
  assert.equal(events.length, 2)
})

test('worker exit invalidates its reads and reconnects without accepting old signals', async t => {
  const { calls, harness } = setup(t)
  const { behavior, inspection } = harness
  const stop = behavior.experimental_watchRpc('activation', { input: scope })
  await settle()
  const { input: { id } } = calls[0] as { input: { id: string } }
  await behavior.experimental_emitHostWorkerExit('remote')
  await settle()
  assert.equal(inspection.experimental_rpcInvalidations.length, 2)
  assert.equal((calls.at(-1) as { method: string }).method, 'watch')
  assert.notDeepEqual(calls.at(-1), calls[0])
  await behavior.experimental_emitHostSignal('remote', 'files', { id, kind: 'watch-error' })
  assert.equal(inspection.experimental_rpcInvalidations.length, 2)
  stop()
})

test('apply one catalog patch per burst, reconcile moves and rescan lost updates', async t => {
  const { environment, catalog, calls, harness } = setup(t, undefined, true)
  const root = await mkdtemp(join(tmpdir(), 'patch-'))
  t.after(() => rm(root, { force: true, recursive: true }))
  Object.assign(environment, { path: root })
  const folder = 'openspec/changes/edit'
  const path = folder + '/tasks.md'
  const other = 'openspec/specs/keep/spec.md'
  await mkdir(join(root, folder), { recursive: true })
  await mkdir(join(root, 'openspec/specs/keep'), { recursive: true })
  await writeFile(join(root, other), '')
  const { behavior, inspection } = harness
  const stop = behavior.experimental_watchRpc('catalog', { input: scope })
  await settle()
  const { input: { id } } = calls[0] as { input: { id: string } }
  const signal = (paths: string[]) => behavior.experimental_emitHostSignal('remote', 'files',
    { id, kind: 'changed', paths })
  const read = async () => (await catalog() as { documents: import('../src/catalog.ts').DocumentMetadata[] }).documents
  const keep = (await read())[0]
  await writeFile(join(root, path), '- [ ] new')
  await signal([path, path])
  assert.deepEqual((await read()).map(file => file.path).sort(), [path, other])
  assert.deepEqual(calls.at(-1), { hostId: 'remote', method: 'catalog', input: { identities: true, root, paths: [path] } })
  await writeFile(join(root, 'temp'), '- [x] done')
  await rename(join(root, 'temp'), join(root, path))
  await signal([path])
  assert.equal((await read()).find(file => file.path === path)?.progress?.done, 1)
  const moved = 'openspec/changes/moved'
  await rename(join(root, folder), join(root, moved))
  await signal([folder, moved, moved + '/tasks.md'])
  const files = await read()
  assert.deepEqual(files, [keep, { ...files[1], path: moved + '/tasks.md' }])
  await rm(join(root, moved), { recursive: true })
  await signal([moved])
  assert.deepEqual(await read(), [keep])
  await rm(join(root, other))
  await behavior.experimental_emitHostSignal('remote', 'files', { id, kind: 'rescan-required' })
  assert.deepEqual(await read(), [])
  assert.deepEqual(calls.at(-1), { hostId: 'remote', method: 'catalog', input: { identities: true, root } })
  assert.equal(inspection.experimental_rpcInvalidations.length, 6)
  stop()
})

test('cancel superseded document reads on matching events and unwatch only', async t => {
  let pending!: AbortSignal
  let finish!: () => void
  const { calls, catalog, harness } = setup(t, undefined, false, signal => {
    pending = signal
    return new Promise(resolve => {
      finish = () => resolve({ source: 'obsolete', revision: 'a'.repeat(64) })
    })
  })
  const { behavior, inspection } = harness
  const { scopeId } = await catalog() as { scopeId: string }
  const input = { ...scope, scopeId, path: 'openspec/specs/name/spec.md' }
  const stop = behavior.experimental_watchRpc('document', { input })
  await settle()
  const { input: { id } } = calls[1] as { input: { id: string } }
  const changed = (path: string) => behavior.experimental_emitHostSignal('remote', 'files',
    { id, kind: 'changed', paths: [path] })
  for (const cancel of [() => changed(input.path), () => changed('openspec/specs/name'), stop]) {
    const read = behavior.callRpc('document', input)
    await settle()
    await changed('openspec/specs/name2/spec.md')
    assert.equal(pending.aborted, false)
    await cancel()
    assert.equal(pending.aborted, true)
    finish()
    assert.equal(await read, 'unavailable')
  }
  assert.equal(inspection.experimental_rpcInvalidations.length, 3)
})

test('stop automatic reconnects after consecutive worker crashes without new events', async t => {
  const { calls, harness } = setup(t)
  const { behavior, inspection } = harness
  const stop = behavior.experimental_watchRpc('activation', { input: scope })
  await settle()
  for (let i = 0; i < 3; i++) {
    await behavior.experimental_emitHostWorkerExit('remote')
    await settle()
  }
  assert.equal(calls.length, 2)
  assert.equal(inspection.experimental_rpcInvalidations.length, 3)
  stop()
  assert.equal(calls.length, 2)
})

test('retire a watched workspace when BB archives the thread before the view unmounts', async t => {
  const { calls, thread, harness } = setup(t)
  const { behavior, inspection } = harness
  const stop = behavior.experimental_watchRpc('activation', { input: scope })
  await settle()
  const { input: { id } } = calls[0] as { input: { id: string } }
  await behavior.emitThreadEvent('thread.archived', { thread })
  await settle()
  assert.deepEqual(calls.at(-1), { hostId: 'remote', method: 'unwatch', input: { id } })
  await behavior.experimental_emitHostSignal('remote', 'files', { id, kind: 'watch-error' })
  assert.equal(inspection.experimental_rpcInvalidations.length, 2)
  stop()
  assert.equal(calls.length, 2)
})

test('session updates verify one file and belong only to the resolved thread workspace', async t => {
  const root = await mkdtemp(join(tmpdir(), 'session-'))
  t.after(() => rm(root, { force: true, recursive: true }))
  const path = 'openspec/changes/edit/design.md'
  await mkdir(join(root, 'openspec/changes/edit'), { recursive: true })
  await writeFile(join(root, path), 'original')
  const { harness, environment, catalog, calls, thread } = setup(t, undefined, true)
  Object.assign(environment, { path: root })
  const { scopeId } = await catalog() as { scopeId: string }
  const input = { ...scope, scopeId }
  const read = (context = input) => harness.behavior.callRpc('session', context)
  const update = (action: string) => harness.behavior.callRpc('updateSession', { ...input, path, action })
  const empty = { members: [], touched: [] }
  assert.deepEqual(await read(), empty)
  assert.equal(await update('attach'), 'saved')
  assert.deepEqual(calls.at(-1), { hostId: 'remote', method: 'catalog', input: { identities: true, root, paths: [path] } })
  assert.equal(harness.inspection.experimental_rpcInvalidations.length, 1)
  for (const change of [{ hostId: 'other' }, { path: join(root, '.') + '/' }, { id: 'other' }, { threadId: 'other' }]) {
    const saved = { ...environment }
    const context = { threadId: change.threadId ?? scope.threadId, environmentId: change.id ?? scope.environmentId }
    Object.assign(thread, { id: context.threadId, environmentId: context.environmentId })
    if (!change.threadId) Object.assign(environment, change)
    const fresh = await catalog(context) as { scopeId: string }
    assert.ok(fresh.scopeId && fresh.scopeId !== scopeId)
    assert.deepEqual(await read({ ...context, scopeId: fresh.scopeId }), empty)
    assert.equal(await read(), 'unavailable')
    assert.equal(await update('detach'), 'unavailable')
    Object.assign(environment, saved)
    Object.assign(thread, { id: scope.threadId, environmentId: scope.environmentId })
  }
  assert.deepEqual(await read(), { members: ['openspec/changes/edit'], touched: [] })
  const before = calls.length
  assert.equal(await update('detach'), 'saved')
  assert.equal(calls.length, before)
  assert.deepEqual(await read(), empty)
})

test('reject forged touches, absent documents and a workspace move during attachment', async t => {
  const root = await mkdtemp(join(tmpdir(), 'session-'))
  t.after(() => rm(root, { force: true, recursive: true }))
  const path = 'openspec/specs/cart/spec.md'
  await mkdir(join(root, 'openspec/specs/cart'), { recursive: true })
  let move = false
  const { harness, environment, catalog } = setup(t, () => {
    if (move) Object.assign(environment, { path: '/other' })
  }, true)
  Object.assign(environment, { path: root })
  const { scopeId } = await catalog() as { scopeId: string }
  const input = { ...scope, scopeId }
  const attach = (extra = {}) => harness.behavior.callRpc('updateSession', { ...input, path, action: 'attach', ...extra })
  for (const invalid of [{ path: '../spec.md' }, { action: 'touch' }, { root }, { touched: [path] }]) {
    await assert.rejects(attach(invalid), { code: 'invalid_input' })
  }
  assert.equal(await attach(), 'unavailable')
  await writeFile(join(root, path), 'original')
  move = true
  assert.equal(await attach(), 'unavailable')
  Object.assign(environment, { path: root })
  assert.deepEqual(await harness.behavior.callRpc('session', input), { members: [], touched: [] })
  assert.equal(harness.inspection.experimental_rpcInvalidations.length, 0)
})

test('restore manually attached changes after plugin restart', async t => {
  const root = await mkdtemp(join(tmpdir(), 'restore-'))
  t.after(() => rm(root, { force: true, recursive: true }))
  const path = 'openspec/changes/edit/design.md'
  await mkdir(join(root, 'openspec/changes/edit'), { recursive: true })
  await writeFile(join(root, path), 'original')
  const { harness, environment, catalog } = setup(t, undefined, true)
  Object.assign(environment, { path: root })
  const { scopeId } = await catalog() as { scopeId: string }
  const input = { ...scope, scopeId }
  assert.equal(await harness.behavior.callRpc('updateSession', { ...input, path, action: 'attach' }), 'saved')
  const next = await harness.lifecycle.reload(plugin)
  t.after(() => next.harness.lifecycle.dispose())
  assert.deepEqual(await next.harness.behavior.callRpc('session', input), {
    members: ['openspec/changes/edit'], touched: [],
  })
})

test('reject invalid session data and fail closed on storage errors until retry', async t => {
  const { bb, harness, catalog } = setup(t)
  const { scopeId } = await catalog() as { scopeId: string }
  const input = { ...scope, scopeId }
  const path = 'openspec/specs/store/spec.md'
  const read = () => harness.behavior.callRpc('session', input)
  const detach = () => harness.behavior.callRpc('updateSession', { ...input, path, action: 'detach' })
  const get = t.mock.method(bb.storage.kv, 'get', async () => ({ members: [path], touched: ['openspec/changes/edit/design.md'] }))
  assert.equal(await read(), 'unavailable')
  assert.equal(await detach(), 'unavailable')
  get.mock.restore()
  const set = t.mock.method(bb.storage.kv, 'set', async () => { throw new Error('private storage detail') })
  assert.equal(await detach(), 'unavailable')
  set.mock.restore()
  assert.equal(await detach(), 'saved')
  assert.deepEqual(await read(), { members: [], touched: [] })
})

const spec = 'openspec/specs/store/spec.md'
const design = 'openspec/changes/edit/design.md'

async function tracking(t: TestContext, onProbe?: () => void) {
  const root = await mkdtemp(join(tmpdir(), 'tracking-'))
  t.after(() => rm(root, { force: true, recursive: true }))
  for (const path of [spec, design]) {
    await mkdir(join(root, path, '..'), { recursive: true })
    await writeFile(join(root, path), 'already dirty')
  }
  const fixture = setup(t, onProbe, true)
  const { environment, catalog, harness, thread } = fixture
  Object.assign(environment, { path: root })
  const rows: ReturnType<typeof completion>[] = []
  type Notify = (message: { id: string, changes: string[] }) => void
  let changed: Notify | undefined
  harness.inspection.sdk.stub('subscribe', ({ event, callback }: { event: string, callback: Notify }) => {
    if (event === 'thread:changed') changed = callback
    return () => { changed = undefined }
  })
  harness.inspection.sdk.stub('threads.events.list', ({ order, afterSeq = 0, limit = 100 }: {
    order: string, afterSeq?: number, limit?: number,
  }) => {
    const matches = rows.filter(row => row.seq > afterSeq)
    return (order === 'desc' ? matches.reverse() : matches).slice(0, limit)
  })
  const { scopeId } = await catalog() as { scopeId: string }
  const input = { ...scope, scopeId }
  return { ...fixture, root, rows, input,
    reset: (change: string) => changed?.({ id: thread.id, changes: [change] }),
    read: () => harness.behavior.callRpc('session', input),
    notify: () => harness.behavior.emitThreadEvent('experimental_thread.events', { thread, sequence: rows.at(-1)!.seq }),
  }
}

test('settings outage preserves navigation and manual actions and pauses automatic attachments', async t => {
  const { harness, input, read, rows, settings, catalog, bb } = await tracking(t)
  const update = (action: string) => harness.behavior.callRpc('updateSession', { ...input, path: design, action })
  await read()
  assert.ok(settings)
  const get = t.mock.method(settings, 'get', async () => { throw new Error('private settings detail') })
  await bb.storage.kv.set(input.scopeId, { view: 'all' })
  const inventory = await catalog() as { navigation: unknown, settingsUnavailable?: boolean }
  assert.equal(inventory.settingsUnavailable, true)
  assert.deepEqual(inventory.navigation, { view: 'all', sort: 'newest', collapsed: [] })
  rows.push(completion(1, { changes: [{ path: spec, kind: 'add' }] }))
  assert.equal(await update('attach'), 'saved')
  assert.deepEqual(await read(), { members: ['openspec/changes/edit'], touched: [], settingsUnavailable: true })
  assert.equal(await update('review'), 'unavailable')
  get.mock.restore()
  assert.equal(await update('review'), 'saved')
  assert.deepEqual(await read(), { members: ['openspec/changes/edit'], touched: [design] })
})

test('review settings failure does not discard fresh edits after recovery', async t => {
  const { harness, input, read, rows, settings } = await tracking(t)
  await read()
  assert.ok(settings)
  const get = t.mock.method(settings, 'get', async () => { throw new Error('offline') })
  assert.equal(await harness.behavior.callRpc('updateSession', {
    ...input, path: design, action: 'review',
  }), 'unavailable')
  get.mock.restore()
  rows.push(completion(1, { changes: [{ path: spec, kind: 'add' }] }))
  assert.deepEqual(await read(), { members: [spec], touched: [spec] })
})

test('agent edit opt-out retains members and allows manual and review actions', async t => {
  const { harness, input, read, rows, notify, calls } = await tracking(t)
  const update = (path: string, action: string) =>
    harness.behavior.callRpc('updateSession', { ...input, path, action })
  assert.equal(await update(spec, 'attach'), 'saved')
  await harness.behavior.setSettings({ attachOnAgentEdit: false })
  const before = calls.length
  rows.push(completion(1, { changes: [spec, design].map(path => ({ path, kind: 'update' })) }))
  await notify()
  assert.deepEqual(await read(), { members: [spec], touched: [], trackingDisabled: true })
  assert.equal(calls.length, before)
  assert.equal(await update(spec, 'detach'), 'saved')
  assert.equal(await update(design, 'review'), 'saved')
  assert.deepEqual(await read(), { members: ['openspec/changes/edit'], touched: [design], trackingDisabled: true })
})

test('a pending history read respects opt-out before a new edit arrives', async t => {
  const { harness, read } = await tracking(t)
  await read()
  harness.inspection.sdk.stub('threads.events.list', async () => {
    await harness.behavior.setSettings({ attachOnAgentEdit: false })
    return [completion(1, { changes: [{ path: spec, kind: 'add' }] })]
  })
  const snapshot = await read()
  assert.deepEqual(snapshot, { members: [], touched: [], trackingDisabled: true })
})

test('re-enable refreshes session hints and excludes delayed and replayed disabled edits', async t => {
  const { harness, read, rows } = await tracking(t)
  const edit = (seq: number, path: string, id = String(seq)) =>
    completion(seq, { id, changes: [{ path, kind: 'update' }] })
  await read()
  await harness.behavior.setSettings({ attachOnAgentEdit: false })
  rows.push(edit(1, spec))
  await read()
  rows.push(edit(2, spec))
  const before = harness.inspection.experimental_rpcInvalidations.length
  const clock = t.mock.method(Date, 'now', () => 3)
  await harness.behavior.setSettings({ attachOnAgentEdit: true })
  clock.mock.restore()
  rows.push(edit(4, design), edit(5, spec, '1'))
  const expected = { members: ['openspec/changes/edit'], touched: [design] }
  const refreshed = harness.inspection.experimental_rpcInvalidations.length > before
  assert.deepEqual(await read(), expected)
  assert.ok(refreshed)
  rows.push(edit(6, spec, '2'))
  assert.deepEqual(await read(), expected)
})

test('live completed edits verify new and dirty targets and invalidate the session', async t => {
  const { root, rows, query, notify, read, harness, calls } = await tracking(t)
  await query()
  rows.push(completion(1, { changes: [
    { kind: 'add', path: spec }, { kind: 'update', path: join(root, design) },
  ] }))
  await notify()
  assert.equal(harness.inspection.experimental_rpcInvalidations.length, 1)
  assert.deepEqual(calls.at(-1), { hostId: 'remote', method: 'catalog', input: { identities: true, root, paths: [spec, design] } })
  assert.deepEqual(await read(), { members: [spec, 'openspec/changes/edit'], touched: [spec, design] })
})

test('ignore ambiguous completions, foreign rows and unsafe targets and verify only move destinations', async t => {
  const { read, rows, calls, root, thread, harness } = await tracking(t)
  const changes = [{ kind: 'update', path: spec }]
  await read()
  rows.push(...[
    { type: 'fileRead' }, { type: 'commandExecution' }, { status: 'failed' }, { status: 'pending' },
    { status: 'interrupted' }, { approvalStatus: 'denied' }, { error: 'failed' },
  ].map((fields, i) => completion(i + 1, { changes, ...fields })))
  rows.push({ ...completion(8, { changes }), threadId: 'other' })
  const missing = 'openspec/specs/gone/spec.md'
  rows.push(completion(9, { changes: [
    { kind: 'delete', path: spec }, { kind: 'update', path: root + '-other/' + spec },
    { kind: 'update', path: '../' + spec }, { kind: 'add', path: missing },
    { kind: 'update', path: 'openspec/changes/archive/design.md' },
    { kind: 'update', path: spec, movePath: join(root, design) },
  ] }))
  const before = calls.length
  await harness.behavior.emitThreadEvent('experimental_thread.events', { thread: { ...thread, id: 'other' }, sequence: 9 })
  assert.equal(calls.length, before)
  assert.deepEqual(await read(), { members: ['openspec/changes/edit'], touched: [design] })
  assert.deepEqual(calls.at(-1), { hostId: 'remote', method: 'catalog', input: { identities: true, root, paths: [missing, design] } })
})

test('start forks after inherited history and reject late copies predating the fork', async t => {
  const { thread, rows, read } = await tracking(t)
  Object.assign(thread, { originKind: 'fork', sourceThreadId: 'original', createdAt: 2 })
  const changes = [{ kind: 'add', path: spec }]
  rows.push(completion(1, { changes }))
  assert.deepEqual(await read(), { members: [], touched: [] })
  rows.push(completion(2, { changes }), completion(3, { changes: [{ kind: 'update', path: design }] }))
  assert.deepEqual(await read(), { members: ['openspec/changes/edit'], touched: [design] })
})

test('discard rewritten or moved history and resume at the new head', async t => {
  const { rows, read, reset, notify } = await tracking(t)
  const empty = { members: [], touched: [] }
  await read()
  for (const change of ['history-rewritten', 'environment-changed']) {
    rows.push(completion(rows.length + 1, { changes: [{ kind: 'add', path: spec }] }))
    reset(change)
    await notify()
    assert.deepEqual(await read(), empty)
  }
  rows.push(completion(3, { changes: [{ kind: 'update', path: design }] }))
  await notify()
  assert.deepEqual(await read(), { members: ['openspec/changes/edit'], touched: [design] })
})

test('drop in-flight confirmations across a rewrite or a temporary root switch', async t => {
  let interrupt: (() => void) | undefined
  const { rows, read, reset, root, environment, notify } = await tracking(t, () => interrupt?.())
  await read()
  for (const change of [() => reset('history-rewritten'), () => Object.assign(environment, { path: '/other' })]) {
    rows.push(completion(rows.length + 1, { changes: [{ kind: 'add', path: spec }] }))
    interrupt = change
    await notify()
    interrupt = undefined
    Object.assign(environment, { path: root })
    assert.deepEqual(await read(), { members: [], touched: [] })
  }
})

test('recover a missed page of edits on reopen and keep exact touches across restart', async t => {
  const { rows, read, harness, input } = await tracking(t)
  await read()
  for (let seq = 1; seq <= 100; seq++) rows.push(completion(seq, { type: 'commandExecution' }))
  rows.push(completion(101, { changes: [{ kind: 'update', path: spec }] }))
  const expected = { members: [spec], touched: [spec] }
  assert.deepEqual(await read(), expected)
  rows.push(completion(102, { type: 'commandExecution', command: 'git commit' }),
    completion(103, { type: 'commandExecution', command: 'git revert' }), completion(104, { type: 'userMessage' }))
  assert.deepEqual(await read(), expected)
  const pages = harness.inspection.sdk.callsTo('threads.events.list').map(([input]) => input as {
    types: string[], order: string, afterSeq: number, limit: number,
  })
  assert.ok(pages.every(page => page.limit <= 100 && page.types.join() === 'item/completed'))
  assert.ok(pages.some(page => page.order === 'asc' && page.afterSeq === 100))
  const next = await harness.lifecycle.reload(plugin)
  t.after(() => next.harness.lifecycle.dispose())
  assert.deepEqual(await next.harness.behavior.callRpc('session', input), expected)
})

test('detach consumes pending changes and resists replay until a new edit', async t => {
  const { rows, read, notify, harness, input } = await tracking(t)
  const changes = [{ kind: 'update', path: spec }]
  const empty = { members: [], touched: [] }
  await read()
  rows.push(completion(1, { changes }))
  const detach = () => harness.behavior.callRpc('updateSession', { ...input, path: spec, action: 'detach' })
  assert.equal(await detach(), 'saved')
  await notify()
  assert.deepEqual(await read(), empty)
  rows.push({ ...completion(2, {}), data: rows[0].data })
  await notify()
  assert.deepEqual(await read(), empty)
  rows.push(completion(3, { changes }))
  await notify()
  assert.deepEqual(await read(), { members: [spec], touched: [spec] })
  assert.equal(await detach(), 'saved')
  const next = await harness.lifecycle.reload(plugin)
  t.after(() => next.harness.lifecycle.dispose())
  assert.deepEqual(await next.harness.behavior.callRpc('session', input), empty)
})

test('history failure leaves saved membership and manual actions available with safe feedback', async t => {
  const { rows, read, harness, input } = await tracking(t)
  await read()
  rows.push(completion(1, { changes: [{ kind: 'add', path: spec }] }))
  await read()
  harness.inspection.sdk.stub('threads.events.list', () => { throw new Error('private history detail') })
  assert.equal(await harness.behavior.callRpc('updateSession', { ...input, path: design, action: 'attach' }), 'saved')
  assert.deepEqual(await read(), { members: [spec, 'openspec/changes/edit'], touched: [spec], historyUnavailable: true })
  assert.equal(await harness.behavior.callRpc('updateSession', { ...input, path: spec, action: 'detach' }), 'saved')
  harness.inspection.sdk.stub('threads.events.list', () => rows)
  assert.deepEqual(await read(), { members: ['openspec/changes/edit'], touched: [] })
})

test('a live update from a different environment breaks continuity for the original workspace', async t => {
  const { rows, read, harness, thread } = await tracking(t)
  await read()
  rows.push(completion(1, { changes: [{ kind: 'add', path: spec }] }))
  await harness.behavior.emitThreadEvent('experimental_thread.events', {
    thread: { ...thread, environmentId: 'other' }, sequence: 1,
  })
  assert.deepEqual(await read(), { members: [], touched: [] })
})

test('activation cannot publish a stale workspace after starting its checkpoint', async t => {
  const { query, environment, harness } = await tracking(t)
  harness.inspection.sdk.stub('threads.events.list', () => {
    Object.assign(environment, { path: '/other' })
    return []
  })
  assert.equal(await query(), 'unavailable')
})

test('notify an open session on failed live persistence and retry the same edit', async t => {
  const { rows, read, notify, harness, bb } = await tracking(t)
  await read()
  const fail = t.mock.method(bb.storage.kv, 'set', async () => { throw new Error('private storage detail') })
  rows.push(completion(1, { changes: [{ kind: 'add', path: spec }] }))
  await notify()
  assert.equal(harness.inspection.experimental_rpcInvalidations.length, 1)
  assert.equal(await read(), 'unavailable')
  fail.mock.restore()
  assert.deepEqual(await read(), { members: [spec], touched: [spec] })
})

test('complete refresh prunes missing touches, deleted specs and archived groups before path reuse', async t => {
  const { root, read, catalog, rows } = await tracking(t)
  await read()
  rows.push(completion(1, { changes: [spec, design].map(path => ({ kind: 'update', path })) }))
  await read()
  const group = 'openspec/changes/edit'
  await writeFile(join(root, group, 'proposal.md'), 'new')
  await rm(join(root, design))
  await rm(join(root, spec))
  await catalog()
  assert.deepEqual(await read(), { members: [group], touched: [] })
  await rename(join(root, group), join(root, 'openspec/changes/archive'))
  await catalog()
  await writeFile(join(root, spec), 'different')
  await rename(join(root, 'openspec/changes/archive'), join(root, group))
  await catalog()
  assert.deepEqual(await read(), { members: [], touched: [] })
})

test('empty activation retires the last attachment even without a mounted catalog', async t => {
  const { root, read, query, input, harness } = await tracking(t)
  assert.equal(await harness.behavior.callRpc('updateSession', { ...input, path: spec, action: 'attach' }), 'saved')
  await rm(join(root, 'openspec/specs/store'), { recursive: true })
  await rm(join(root, 'openspec/changes/edit'), { recursive: true })
  assert.equal(await query(), 'empty')
  assert.deepEqual(await read(), { members: [], touched: [] })
})

test('stale or incomplete inventory cannot remove saved attachments', async t => {
  let interrupt: (() => void) | undefined
  const { root, read, catalog, environment, input, harness } = await tracking(t, () => interrupt?.())
  assert.equal(await harness.behavior.callRpc('updateSession', { ...input, path: spec, action: 'attach' }), 'saved')
  await rm(join(root, spec))
  interrupt = () => Object.assign(environment, { path: '/other' })
  assert.equal(await catalog(), 'unavailable')
  interrupt = undefined
  Object.assign(environment, { path: root })
  assert.deepEqual(await read(), { members: [spec], touched: [] })
  if (process.platform !== 'win32' && process.getuid?.() !== 0) {
    const directory = join(root, 'openspec/specs/store')
    await chmod(directory, 0)
    try {
      assert.equal((await catalog() as { partial: boolean }).partial, true)
      assert.deepEqual(await read(), { members: [spec], touched: [] })
    } finally {
      await chmod(directory, 0o700)
    }
  }
})

test('follow verified canonical, change directory and delta moves without exposing identities', async t => {
  const { root, read, catalog, rows } = await tracking(t)
  const delta = 'openspec/changes/edit/specs/old/spec.md'
  await mkdir(join(root, delta, '..'), { recursive: true })
  await writeFile(join(root, delta), 'delta')
  await read()
  rows.push(completion(1, { changes: [spec, design, delta].map(path => ({ kind: 'update', path })) }))
  await read()
  const moved = 'openspec/specs/new/spec.md'
  const group = 'openspec/changes/next'
  await rename(join(root, spec, '..'), join(root, moved, '..'))
  await rename(join(root, delta, '..'), join(root, 'openspec/changes/edit/specs/new'))
  await rename(join(root, 'openspec/changes/edit'), join(root, group))
  const result = await catalog() as { documents: object[] }
  assert.ok(result.documents.every(file => Object.keys(file).sort().join() === 'mtimeMs,path'))
  assert.deepEqual(await read(), {
    members: [moved, group], touched: [moved, group + '/design.md', group + '/specs/new/spec.md'],
  })
})

test('a same-content copy stays outside membership even when it replaces a moved original', async t => {
  const { root, read, catalog, input, harness } = await tracking(t)
  const copy = 'openspec/specs/copy/spec.md'
  await mkdir(join(root, copy, '..'))
  assert.equal(await harness.behavior.callRpc('updateSession', { ...input, path: spec, action: 'attach' }), 'saved')
  await copyFile(join(root, spec), join(root, copy))
  await catalog()
  assert.deepEqual(await read(), { members: [spec], touched: [] })
  await rename(join(root, spec), join(root, copy))
  await copyFile(join(root, copy), join(root, spec))
  await catalog()
  assert.deepEqual(await read(), { members: [copy], touched: [] })
  await rm(join(root, copy))
  await catalog()
  assert.deepEqual(await read(), { members: [], touched: [] })
})

test('clear drains pending edits, rejects stale scopes and failed writes, and permits fresh actions', async t => {
  const { read, rows, harness, bb, input, root, environment } = await tracking(t)
  const clear = () => harness.behavior.callRpc('clearSession', input)
  const attach = () => harness.behavior.callRpc('updateSession', { ...input, path: spec, action: 'attach' })
  assert.equal(await attach(), 'saved')
  Object.assign(environment, { path: '/other' })
  assert.equal(await clear(), 'unavailable')
  Object.assign(environment, { path: root })
  const fail = t.mock.method(bb.storage.kv, 'set', async () => { throw new Error('private storage detail') })
  assert.equal(await clear(), 'unavailable')
  fail.mock.restore()
  assert.deepEqual(await read(), { members: [spec], touched: [] })
  rows.push(completion(1, { changes: [{ kind: 'update', path: design }] }))
  assert.equal(await clear(), 'saved')
  rows.push({ ...completion(2, {}), data: rows[0].data })
  assert.deepEqual(await read(), { members: [], touched: [] })
  assert.equal(await attach(), 'saved')
  rows.push(completion(3, { changes: [{ kind: 'update', path: design }] }))
  assert.deepEqual(await read(), { members: [spec, 'openspec/changes/edit'], touched: [design] })
  await assert.rejects(harness.behavior.callRpc('clearSession', { ...input, path: spec }), { code: 'invalid_input' })
})

test('dismissed completions cannot replay beyond the recent window across reload', async t => {
  const { rows, read, input, harness } = await tracking(t)
  await read()
  const original = completion(1, { changes: [{ kind: 'update', path: spec }] })
  rows.push(original)
  assert.equal(await harness.behavior.callRpc('updateSession', { ...input, path: spec, action: 'detach' }), 'saved')
  for (let seq = 2; seq <= 258; seq++) {
    rows.push(completion(seq, { changes: [{ kind: 'update', path: design }] }))
  }
  assert.equal(await harness.behavior.callRpc('clearSession', input), 'saved')
  const next = await harness.lifecycle.reload(plugin)
  t.after(() => next.harness.lifecycle.dispose())
  const resume = () => next.harness.behavior.callRpc('session', input)
  let page = [rows.at(-1)!]
  next.harness.inspection.sdk.stub('threads.events.list', () => page)
  const empty = { members: [], touched: [] }
  assert.deepEqual(await resume(), empty)
  page = [{ ...original, seq: 259 }, { ...rows[1], seq: 260 }]
  assert.deepEqual(await resume(), empty)
  page = [completion(261, { changes: [{ kind: 'update', path: spec }] })]
  assert.deepEqual(await resume(), { members: [spec], touched: [spec] })
})

test('deleting a thread after reload retires every workspace and replay page only for that thread', async t => {
  const { thread, rows, read, catalog, environment, harness, input } = await tracking(t)
  const attach = (context: typeof input) =>
    harness.behavior.callRpc('updateSession', { ...context, path: spec, action: 'attach' })
  await read()
  for (let seq = 1; seq <= 257; seq++) rows.push(completion(seq, { changes: [{ kind: 'add', path: spec }] }))
  await read()
  Object.assign(environment, { hostId: 'other-host' })
  const otherHost = await catalog() as { scopeId: string }
  assert.equal(await attach({ ...scope, scopeId: otherHost.scopeId }), 'saved')
  const other = { ...scope, threadId: 'other-thread' }
  Object.assign(thread, { id: other.threadId })
  const otherThread = await catalog(other) as { scopeId: string }
  const context = { ...other, scopeId: otherThread.scopeId }
  assert.equal(await attach(context), 'saved')
  Object.assign(thread, { id: scope.threadId })
  const next = await harness.lifecycle.reload(plugin)
  t.after(() => next.harness.lifecycle.dispose())
  const keys = () => next.bb.storage.kv.list('session/')
  assert.equal((await keys()).length, 4)
  const { errors } = await next.harness.behavior.emitThreadEvent('thread.deleted', { thread })
  assert.deepEqual(errors, [])
  assert.equal((await keys()).length, 1)
  Object.assign(thread, { id: other.threadId })
  assert.deepEqual(await next.harness.behavior.callRpc('session', context), { members: [spec], touched: [] })
})

test('adopt earlier saved attachments on verified access and preserve them through thread archive', async t => {
  const { bb, input, harness, thread, read } = await tracking(t)
  const previous = 'session/' + input.scopeId
  const snapshot = { members: [spec], touched: [spec] }
  await bb.storage.kv.set(previous, { ...snapshot, recent: [] })
  assert.deepEqual(await read(), snapshot)
  assert.equal(await bb.storage.kv.get(previous), undefined)
  await harness.behavior.emitThreadEvent('thread.archived', { thread })
  assert.deepEqual(await read(), snapshot)
  await harness.behavior.emitThreadEvent('thread.deleted', { thread })
  assert.deepEqual(await bb.storage.kv.list('session/'), [])
})

test('deletion waits out a pending save without retaining the resulting session', async t => {
  const { bb, input, harness, thread } = await tracking(t)
  const set = bb.storage.kv.set.bind(bb.storage.kv)
  let start!: () => void
  let resume!: () => void
  const started = new Promise<void>(resolve => { start = resolve })
  const gate = new Promise<void>(resolve => { resume = resolve })
  t.mock.method(bb.storage.kv, 'set', async (key: string, value: unknown) => {
    start()
    await gate
    await set(key, value)
  })
  const saving = harness.behavior.callRpc('updateSession', { ...input, path: spec, action: 'attach' })
  await started
  const deletion = harness.behavior.emitThreadEvent('thread.deleted', { thread })
  resume()
  await saving
  await deletion
  assert.deepEqual(await bb.storage.kv.list('session/'), [])
})

test('retry cleanup on a transient KV failure during thread deletion', async t => {
  const { bb, input, harness, thread } = await tracking(t)
  assert.equal(await harness.behavior.callRpc('updateSession', { ...input, path: spec, action: 'attach' }), 'saved')
  t.mock.method(bb.storage.kv, 'delete', async () => { throw new Error('private') }, { times: 1 })
  await harness.behavior.emitThreadEvent('thread.deleted', { thread })
  assert.deepEqual(await bb.storage.kv.list('session/'), [])
})

test('failed empty reconciliation reaches the catalog warning and remains retryable', async t => {
  const { bb, read, root, catalog, query, input, harness } = await tracking(t)
  assert.equal(await harness.behavior.callRpc('updateSession', { ...input, path: spec, action: 'attach' }), 'saved')
  await rm(join(root, 'openspec/specs/store'), { recursive: true })
  await rm(join(root, 'openspec/changes/edit'), { recursive: true })
  const fail = t.mock.method(bb.storage.kv, 'set', async () => { throw new Error('private storage failure') })
  assert.equal(await query(), 'detected')
  assert.equal((await catalog() as { sessionError: boolean }).sessionError, true)
  assert.deepEqual(await read(), { members: [spec], touched: [] })
  fail.mock.restore()
  assert.equal(await query(), 'empty')
  assert.deepEqual(await read(), { members: [], touched: [] })
})

test('discard a refresh when the host changes while loading saved membership', async t => {
  const { root, bb, read, catalog, environment, harness, input } = await tracking(t)
  assert.equal(await harness.behavior.callRpc('updateSession', { ...input, path: spec, action: 'attach' }), 'saved')
  await rm(join(root, spec))
  const get = bb.storage.kv.get.bind(bb.storage.kv)
  const move = t.mock.method(bb.storage.kv, 'get', async (key: string) => {
    if (key.startsWith('session/')) Object.assign(environment, { hostId: 'other' })
    return get(key)
  })
  assert.equal(await catalog(), 'unavailable')
  move.mock.restore()
  Object.assign(environment, { hostId: 'remote' })
  assert.deepEqual(await read(), { members: [spec], touched: [] })
})

test('review opt-out skips session storage and leaves agent edits enabled', async t => {
  const { harness, input, read, rows, bb } = await tracking(t)
  const review = (scopeId = input.scopeId) =>
    harness.behavior.callRpc('updateSession', { ...input, scopeId, path: design, action: 'review' })
  await read()
  await harness.behavior.setSettings({ attachOnReview: false })
  rows.push(completion(1, { changes: [{ path: spec, kind: 'add' }] }))
  const previous = { members: [spec], touched: [spec] }
  assert.deepEqual(await read(), previous)
  const get = t.mock.method(bb.storage.kv, 'get', async () => { throw new Error('offline') })
  assert.equal(await review(), 'saved')
  assert.equal(await review('9'.repeat(64)), 'unavailable')
  assert.equal(get.mock.callCount(), 0)
  get.mock.restore()
  await harness.behavior.setSettings({ attachOnReview: true })
  assert.deepEqual(await read(), previous)
  assert.equal(await review(), 'saved')
  assert.deepEqual(await read(), { members: [spec, 'openspec/changes/edit'], touched: [spec, design] })
})

test('review attaches a verified spec or entire change once and touches only reviewed files', async t => {
  const { read, harness, input } = await tracking(t)
  const review = (path: string, scopeId = input.scopeId) =>
    harness.behavior.callRpc('updateSession', { ...input, scopeId, path, action: 'review' })
  assert.equal(await review(design, '9'.repeat(64)), 'unavailable')
  assert.equal(await review('openspec/changes/edit/tasks.md'), 'unavailable')
  assert.deepEqual(await read(), { members: [], touched: [] })
  for (const path of [spec, design, spec, design]) assert.equal(await review(path), 'saved')
  assert.deepEqual(await read(), { members: [spec, 'openspec/changes/edit'], touched: [spec, design] })
})

test('release watches across repeated thread and tab switches and unload', async t => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] })
  const { thread, environment, harness, query, catalog, calls } = setup(t)
  const { behavior, inspection } = harness
  const ids = (method: string) => calls.filter(call => call.method === method)
    .map(call => (call.input as { id: string }).id).sort()
  let subscriptions = 0
  inspection.sdk.stub('subscribe', () => {
    subscriptions++
    return () => { subscriptions-- }
  })
  for (let i = 0; i < 32; i++) {
    thread.id = 'switch-' + i % 4
    const input = { threadId: thread.id, environmentId: environment.id }
    assert.equal(await query(input), 'empty')
    assert.equal(subscriptions, 1)
    const { scopeId } = await catalog(input) as { scopeId: string }
    calls.length = 0
    const stop = [
      behavior.experimental_watchRpc('activation', { input }),
      behavior.experimental_watchRpc('catalog', { input }),
      behavior.experimental_watchRpc('document', { input: { ...input, scopeId, path: spec } }),
    ]
    await settle()
    const watches = ids('watch')
    assert.equal(new Set(watches).size, 3)
    t.mock.timers.tick(15000)
    await settle()
    assert.equal(calls.length, 3)
    for (const release of stop) release()
    await settle()
    assert.deepEqual(ids('unwatch'), watches)
  }
  await harness.lifecycle.dispose()
  assert.equal(subscriptions, 0)
  t.mock.timers.tick(15000)
  await settle()
  assert.equal(calls.length, 6)
})

test('file opener verifies a single canonical file without loading the inventory', async t => {
  const { harness, environment, calls, bb } = setup(t, undefined, true)
  const root = await mkdtemp(join(tmpdir(), 'open-file-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  Object.assign(environment, { path: root })
  const path = 'openspec/specs/a/spec.md'
  await mkdir(join(root, 'openspec/specs/a'), { recursive: true })
  await writeFile(join(root, path), 'Hello')
  const save = t.mock.method(bb.storage.kv, 'set')
  const result = await harness.behavior.callRpc('resolveFile', { ...scope, path })
  assert.match(String(result), /^[a-f0-9]{64}$/)
  assert.deepEqual(calls, [{ method: 'catalog', hostId: 'remote', input: { root, paths: [path] } }])
  assert.equal(save.mock.callCount(), 0)
})

test('file opener rejects traversal and mismatched source identities before host access', async t => {
  const { harness, calls } = setup(t)
  const resolve = (extra: object) => harness.behavior.callRpc('resolveFile', {
    ...scope, path: 'openspec/specs/a/spec.md', ...extra,
  })
  await assert.rejects(resolve({ path: 'openspec/specs/../spec.md' }), { code: 'invalid_input' })
  for (const extra of [{ projectId: 'other' }, { hostId: 'other' }, { environmentId: 'other' }]) {
    assert.equal(await resolve(extra), 'unavailable')
  }
  assert.deepEqual(calls, [])
})

test('file opener withholds missing and linked files and failed or superseded lookups', async t => {
  const root = await mkdtemp(join(tmpdir(), 'open-file-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const path = 'openspec/specs/a/spec.md'
  await mkdir(join(root, 'openspec/specs/a'), { recursive: true })
  const { harness, environment } = setup(t, undefined, true)
  Object.assign(environment, { path: root })
  const lookup = (host: typeof harness) => host.behavior.callRpc('resolveFile', { ...scope, path })
  assert.equal(await lookup(harness), 'unavailable')
  await writeFile(join(root, 'other'), 'private')
  await symlink(join(root, 'other'), join(root, path))
  assert.equal(await lookup(harness), 'unavailable')
  const offline = setup(t, () => { throw Error('private') })
  assert.equal(await lookup(offline.harness), 'unavailable')
  await rm(join(root, path))
  await writeFile(join(root, path), 'valid')
  const moved = setup(t, () => { Object.assign(moved.environment, { path: '/other' }) }, true)
  Object.assign(moved.environment, { path: root })
  assert.equal(await lookup(moved.harness), 'unavailable')
})
