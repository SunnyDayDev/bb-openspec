import { markdown } from '../src/task-progress.ts'
import { discover } from '../src/discovery.ts'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { syncBuiltinESMExports } from 'node:module'
import { link, rename, stat, chmod, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { experimental_createHostEntryHarness } from '@get-bb/plugin-sdk/testing/host'
import entry from '../src/host.ts'

async function workspace(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'activation-'))
  t.after(() => rm(root, { force: true, recursive: true }))
  const host = experimental_createHostEntryHarness(entry)
  t.after(() => host.experimental_dispose())
  return {
    root,
    path: join(root, 'openspec'),
    probe: () => host.experimental_call('probe', { root }),
    catalog: (paths?: string[]) => host.experimental_call('catalog', { root, ...paths && { paths } }),
    read: (path: string) => host.experimental_call('document', { root, path }),
  }
}

test('each direct marker qualifies on its own, even malformed configuration', async t => {
  for (const name of ['config.yaml', 'config.yml', 'specs', 'changes']) {
    const { path, probe } = await workspace(t)
    await mkdir(path)
    const marker = join(path, name)
    if (name.startsWith('config')) await writeFile(marker, 'schema: [')
    else await mkdir(marker)
    assert.equal(await probe(), 'empty', name)
  }
})

test('ignore nested roots, tooling, empty directories, wrong kinds and links', async t => {
  const { root, path, probe } = await workspace(t)
  const nested = join(root, 'pkg', 'openspec')
  await mkdir(join(nested, 'specs'), { recursive: true })
  await mkdir(join(root, '.agents', 'skills', 'openspec'), { recursive: true })
  await writeFile(join(root, 'openspec-cli'), '')
  assert.equal(await probe(), 'absent')
  await mkdir(path)
  assert.equal(await probe(), 'absent')
  await mkdir(join(path, 'config.yaml'))
  await writeFile(join(path, 'specs'), '')
  await symlink(join(nested, 'specs'), join(path, 'changes'))
  await symlink(join(path, 'specs'), join(path, 'config.yml'))
  assert.equal(await probe(), 'absent')

  const other = await workspace(t)
  await symlink(nested, other.path)
  assert.equal(await other.probe(), 'absent')
})

test('a missing workspace is unavailable, distinct from an absent marker', async t => {
  const { root, probe } = await workspace(t)
  await rm(root, { recursive: true })
  assert.equal(await probe(), 'unavailable')
})

test('any entry in either marker directory prevents a false empty status', async t => {
  for (const name of ['changes', 'specs']) {
    const { path, probe } = await workspace(t)
    await mkdir(join(path, 'specs'), { recursive: true })
    await mkdir(join(path, 'changes'))
    await writeFile(join(path, name, '.keep'), '')
    assert.equal(await probe(), 'detected')
  }
})

test('a confirmed but unreadable marker still qualifies without claiming emptiness', {
  skip: process.platform === 'win32' || process.getuid?.() === 0,
}, async t => {
  const { path, probe } = await workspace(t)
  const marker = join(path, 'specs')
  await mkdir(marker, { recursive: true })
  await chmod(marker, 0)
  try {
    assert.equal(await probe(), 'detected')
  } finally {
    await chmod(marker, 0o700)
  }
})

async function document(root: string, path: string) {
  const file = join(root, path)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, 'private document', { mode: 0 })
  return { path, mtimeMs: (await stat(file)).mtimeMs }
}

test('catalog returns only metadata, including a change with just a delta', async t => {
  const { root, catalog } = await workspace(t)
  const paths = [
    'openspec/changes/a/design.md', 'openspec/changes/a/proposal.md', 'openspec/changes/a/tasks.md',
    'openspec/changes/b/specs/ui/menu/spec.md', 'openspec/specs/spec.md', 'openspec/specs/ui/menu/spec.md',
  ]
  const expected = await Promise.all(paths.map(path => document(root, path)))
  const result = await catalog()
  assert.notEqual(result, 'unavailable')
  if (result !== 'unavailable') {
    assert.equal(result.partial, false)
    assert.deepEqual(result.documents.sort((a, b) => a.path.localeCompare(b.path)), expected)
  }
})

test('exclude archive, other projects and links to internal and external targets', async t => {
  const { root, path, catalog } = await workspace(t)
  const other = await workspace(t)
  const keep = await document(root, 'openspec/specs/keep/spec.md')
  await document(other.root, 'openspec/specs/external/spec.md')
  await document(root, 'openspec/changes/archive/old/specs/nested/spec.md')
  await document(root, 'openspec/changes/archive/tasks.md')
  await document(root, 'openspec/changes/current/extra.md')
  await document(root, 'openspec/changes/current/sub/design.md')
  await document(root, 'openspec/config.yaml')
  await document(root, 'pkg/openspec/specs/other/spec.md')
  await symlink(join(other.path, 'specs'), join(path, 'specs', 'outside'))
  await symlink(join(path, 'specs', 'keep'), join(path, 'specs', 'inside'))
  await symlink(join(root, keep.path), join(path, 'changes', 'current', 'tasks.md'))
  assert.deepEqual(await catalog(), { documents: [keep], partial: false })
  const linked = await workspace(t)
  await symlink(path, linked.path)
  assert.equal(await linked.catalog(), 'unavailable')
})

test('unreadable branches leave a partial catalog with verified siblings', {
  skip: process.platform === 'win32' || process.getuid?.() === 0,
}, async t => {
  const { root, path, catalog } = await workspace(t)
  const keep = await document(root, 'openspec/specs/keep/spec.md')
  const denied = join(path, 'specs', 'private')
  await mkdir(denied, { mode: 0 })
  try {
    assert.deepEqual(await catalog(), { documents: [keep], partial: true })
  } finally {
    await chmod(denied, 0o700)
  }
})

// Inject a change at an exact metadata boundary without racing the filesystem.
async function beforeStat<T>(t: TestContext, change: (path: string) => Promise<void>, run: () => Promise<T>) {
  const original = fs.lstat
  const mock = t.mock.method(fs, 'lstat', async (path: string, options?: { bigint?: boolean }) => {
    await change(path)
    return original(path, options)
  })
  syncBuiltinESMExports()
  try {
    return await run()
  } finally {
    mock.mock.restore()
    syncBuiltinESMExports()
  }
}

test('full and targeted discovery discard earlier rows under a replaced directory', async t => {
  for (const targeted of [false, true]) {
    const { root, catalog } = await workspace(t)
    const keep = await document(root, 'openspec/specs/keep/spec.md')
    const old = await document(root, 'openspec/specs/old/spec.md')
    const parent = join(await fs.realpath(root), dirname(old.path))
    let checks = 0
    const result = await beforeStat(t, async path => {
      if (path !== parent || ++checks !== 2) return
      await rename(parent, join(root, 'retired'))
      await mkdir(parent)
    }, () => catalog(targeted ? [keep.path, old.path] : undefined))
    assert.equal(checks, 2)
    assert.deepEqual(result, { documents: [keep], partial: true })
    assert.deepEqual(await catalog(), { documents: [keep], partial: false })
  }
})

test('a document that disappears after enumeration makes only that scan partial', async t => {
  const { root, catalog } = await workspace(t)
  const keep = await document(root, 'openspec/specs/keep/spec.md')
  const lost = await document(root, 'openspec/changes/edit/tasks.md')
  const file = join(await fs.realpath(root), lost.path)
  const result = await beforeStat(t, async path => {
    if (path === file) await rm(file)
  }, catalog)
  assert.deepEqual(result, { documents: [keep], partial: true })
  assert.deepEqual(await catalog(), { documents: [keep], partial: false })
})

test('hitting the entry budget stops the scan without reporting a complete result', async t => {
  const { root } = await workspace(t)
  await document(root, 'openspec/specs/one/spec.md')
  await document(root, 'openspec/specs/two/spec.md')
  const result = await discover(root, new AbortController().signal, 3)
  assert.ok(result !== 'unavailable' && result.partial)
  assert.equal(result.documents.length, 1)
})

test('inspect known marker directories even when their parent is only searchable', {
  skip: process.platform === 'win32' || process.getuid?.() === 0,
}, async t => {
  const { root, path, catalog } = await workspace(t)
  const keep = await document(root, 'openspec/specs/keep/spec.md')
  await chmod(path, 0o100)
  try {
    assert.deepEqual(await catalog(), { documents: [keep], partial: false })
  } finally {
    await chmod(path, 0o700)
  }
})

test('read complete UTF-8 bytes with stable content revisions', async t => {
  const { root, read } = await workspace(t)
  const path = 'openspec/specs/世界/spec.md'
  const file = join(root, path)
  await mkdir(dirname(file), { recursive: true })
  const source = '\uFEFF# 😀\r\n' + 'large'.repeat(250000)
  await writeFile(file, source)
  const snapshot = await read(path)
  assert.ok(typeof snapshot !== 'string')
  assert.equal(snapshot.source, source)
  assert.match(snapshot.revision, /^[a-f0-9]{64}$/)
  assert.deepEqual(await read(path), snapshot)
  await writeFile(file, '')
  const empty = await read(path)
  assert.ok(typeof empty !== 'string')
  assert.equal(empty.source, '')
  assert.notEqual(empty.revision, snapshot.revision)
})

test('refuse missing, linked, unsupported and invalid UTF-8 documents', async t => {
  const { root, path, read } = await workspace(t)
  const other = await workspace(t)
  const file = 'openspec/specs/spec.md'
  const outside = join(other.root, file)
  await mkdir(dirname(outside), { recursive: true })
  await writeFile(outside, 'private')
  await mkdir(path)
  await symlink(dirname(outside), join(path, 'specs'))
  assert.equal(await read(file), 'unavailable')
  await rm(join(path, 'specs'))
  await mkdir(join(path, 'specs'))
  await symlink(outside, join(root, file))
  assert.equal(await read(file), 'unavailable')
  await rm(join(root, file))
  assert.equal(await read(file), 'missing')
  await writeFile(join(root, file), Buffer.from([255]))
  assert.equal(await read(file), 'unavailable')
  for (const invalid of ['openspec/changes/archive/tasks.md', '../spec.md', outside]) {
    await assert.rejects(read(invalid))
  }
})

test('a replaced or missing path after reading withholds bytes, closes the file and allows retry', async t => {
  for (const change of ['missing', 'file', 'link', 'parent']) {
    const { root, read } = await workspace(t)
    const path = 'openspec/specs/one/spec.md'
    const file = join(await fs.realpath(root), path)
    const target = change === 'parent' ? dirname(file) : file
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, 'original')
    const open = t.mock.method(fs, 'open')
    let checks = 0
    try {
      const result = await beforeStat(t, async name => {
        if (name !== target || ++checks !== 2) return
        await rename(target, join(root, 'retired'))
        if (change === 'link') await symlink(join(root, 'retired'), file)
        if (change === 'parent') await mkdir(dirname(file))
        if (change === 'file' || change === 'parent') await writeFile(file, 'new')
      }, () => read(path))
      assert.equal(checks, 2)
      assert.equal(result, change === 'missing' ? 'missing' : 'unavailable', change)
      assert.equal(open.mock.callCount(), 1)
      const handle = await open.mock.calls[0].result
      assert.equal(handle?.fd, -1)
    } finally {
      open.mock.restore()
      syncBuiltinESMExports()
    }
    if (change === 'link') await rm(file)
    await writeFile(file, 'verified retry')
    const next = await read(path)
    assert.ok(typeof next === 'object')
    assert.equal(next.source, 'verified retry')
  }
})

test('catalog returns counts alone for a verified checklist without modifying it', async t => {
  const { root, catalog, read } = await workspace(t)
  const path = 'openspec/changes/cart/tasks.md'
  const source = '## Private\r\n- [X] secret\r\n  - [ ] private\r\n\r\n~~~\r\n- [ ] example\r\n~~~'
  await mkdir(dirname(join(root, path)), { recursive: true })
  await writeFile(join(root, path), source)
  const { mtimeMs } = await stat(join(root, path))
  const before = await read(path)
  assert.deepEqual(await catalog(), {
    documents: [{ path, mtimeMs, progress: { done: 1, total: 2 } }], partial: false,
  })
  assert.deepEqual(await read(path), before)
  assert.equal((await stat(join(root, path))).mtimeMs, mtimeMs)
})

test('isolate missing, empty, invalid and unparseable checklists in the catalog', async t => {
  const { root, catalog } = await workspace(t)
  const parse = markdown.parse.bind(markdown)
  t.mock.method(markdown, 'parse', (source: string) => {
    if (source === 'broken') throw new Error('private')
    return parse(source)
  })
  const expected = []
  for (const [file, content] of [
    ['a/tasks.md', 'broken'], ['b/tasks.md', ''], ['c/tasks.md', Buffer.from([255])],
    ['d/proposal.md', '- [X] not Tasks'], ['e/tasks.md', '- [ ] pending'],
  ] as const) {
    const path = 'openspec/changes/' + file
    await mkdir(dirname(join(root, path)), { recursive: true })
    await writeFile(join(root, path), content)
    expected.push({
      path, mtimeMs: (await stat(join(root, path))).mtimeMs,
      ...file === 'e/tasks.md' ? { progress: { done: 0, total: 1 } } : {},
    })
  }
  const result = await catalog()
  assert.ok(result !== 'unavailable' && !result.partial)
  assert.deepEqual(result.documents.sort((a, b) => a.path.localeCompare(b.path)), expected)
})

test('native watch coalesces OpenSpec hints and releases subscriptions', async t => {
  const { root } = await workspace(t)
  let send!: import('@get-bb/plugin-sdk').ExperimentalHostWatchListener
  let disposed = 0
  const host = experimental_createHostEntryHarness(entry, {
    experimental_watch(options, listener) {
      assert.equal(options.rootPath, root)
      assert.ok(options.ignoredPaths?.includes('openspec/changes/archive'))
      assert.ok(options.debounceMs && options.maxWaitMs)
      send = listener
      return { async dispose() { disposed++ } }
    },
  })
  const id = 'one'
  assert.equal(await host.experimental_call('watch', { root, id }), true)
  const path = 'openspec/changes/a/tasks.md'
  await send({ kind: 'changed', changes: [
    path, path, 'openspec', 'openspec/changes/archive/old/tasks.md', '../openspec/specs/spec.md',
    'pkg/openspec/config.yml', 'openspec/random.txt',
  ].map(name => ({ path: join(root, name), type: 'update' })) })
  await send({ kind: 'rescan-required' })
  await send({ kind: 'watch-error', message: 'private' })
  assert.deepEqual(host.experimental_getSignals().map(event => event.payload), [
    { id, kind: 'changed', paths: [path, 'openspec'] },
    { id, kind: 'rescan-required' }, { id, kind: 'watch-error' },
  ])
  await host.experimental_call('unwatch', { id })
  await send({ kind: 'rescan-required' })
  assert.equal(host.experimental_getSignals().length, 3)
  assert.equal(disposed, 1)
  await host.experimental_call('watch', { root, id: 'two' })
  await host.experimental_dispose()
  assert.equal(disposed, 2)
})

test('incremental discovery visits only requested subtrees and verifies every ancestor', async t => {
  const { root } = await workspace(t)
  const { root: outside } = await workspace(t)
  const host = experimental_createHostEntryHarness(entry)
  t.after(() => host.experimental_dispose())
  const path = 'openspec/changes/edit/tasks.md'
  const other = 'openspec/changes/other/tasks.md'
  for (const name of [path, other]) {
    await mkdir(dirname(join(root, name)), { recursive: true })
    await writeFile(join(root, name), '- [x] done')
  }
  const external = 'openspec/specs/linked/sub/spec.md'
  await document(outside, external)
  await mkdir(join(root, 'openspec/specs'))
  await symlink(join(outside, 'openspec/specs/linked'), join(root, 'openspec/specs/linked'))
  const refresh = (paths: string[]) => host.experimental_call('catalog', { root, paths })
  const file = { path, progress: { done: 1, total: 1 }, mtimeMs: (await stat(join(root, path))).mtimeMs }
  assert.deepEqual(await refresh([path, external]), { partial: false, documents: [file] })
  assert.deepEqual(await refresh([dirname(path)]), { partial: false, documents: [file] })
  await rm(join(root, path))
  assert.deepEqual(await refresh([path]), { partial: false, documents: [] })
  await assert.rejects(refresh(['openspec/changes/archive']))
  await assert.rejects(refresh(['openspec/specs/../specs']))
})

test('temporary file I/O failure is retryable without treating denied access as stale', async t => {
  const { root, read } = await workspace(t)
  const path = 'openspec/specs/spec.md'
  await mkdir(join(root, 'openspec/specs'), { recursive: true })
  await writeFile(join(root, path), 'ok')
  let code = 'EIO'
  const mock = t.mock.method(fs, 'open', async () => {
    throw Object.assign(new Error('private'), { code })
  })
  syncBuiltinESMExports()
  try {
    assert.equal(await read(path), 'temporary')
    code = 'EACCES'
    assert.equal(await read(path), 'unavailable')
  } finally {
    mock.mock.restore()
    syncBuiltinESMExports()
  }
  assert.equal(typeof await read(path), 'object')
})

test('verified single-link document identity follows a rename and excludes hard links', async t => {
  const { root, read } = await workspace(t)
  const path = 'openspec/specs/old/spec.md'
  const next = 'openspec/specs/new/spec.md'
  await mkdir(dirname(join(root, path)), { recursive: true })
  await writeFile(join(root, path), 'example')
  const before = await read(path)
  assert.ok(typeof before === 'object' && before.fileId)
  await rename(dirname(join(root, path)), dirname(join(root, next)))
  const after = await read(next)
  assert.ok(typeof after === 'object')
  assert.equal(after.fileId, before.fileId)
  await link(join(root, next), join(root, 'alias'))
  const aliased = await read(next)
  assert.ok(typeof aliased === 'object')
  assert.equal(aliased.fileId, undefined)
})

test('unwatch during registration releases the late subscription without forwarding events', async t => {
  const { root } = await workspace(t)
  let started!: () => void
  const registering = new Promise<void>(resolve => { started = resolve })
  let finish!: () => void
  const pending = new Promise<void>(resolve => { finish = resolve })
  let send!: import('@get-bb/plugin-sdk').ExperimentalHostWatchListener
  let disposed = 0
  const host = experimental_createHostEntryHarness(entry, {
    async experimental_watch(_, listener) {
      send = listener
      started()
      await pending
      return { async dispose() { disposed++ } }
    },
  })
  t.after(() => host.experimental_dispose())
  const id = 'pending'
  const watch = host.experimental_call('watch', { root, id })
  await registering
  await host.experimental_call('unwatch', { id })
  finish()
  assert.equal(await watch, false)
  await send({ kind: 'rescan-required' })
  assert.deepEqual(host.experimental_getSignals(), [])
  await host.experimental_call('unwatch', { id })
  assert.equal(disposed, 1)
})

test('failed registration can retry and obsolete callbacks stay silent after a failed disposal', async t => {
  const { root } = await workspace(t)
  const listeners: import('@get-bb/plugin-sdk').ExperimentalHostWatchListener[] = []
  let disposed = 0
  const host = experimental_createHostEntryHarness(entry, {
    async experimental_watch(_, listener) {
      listeners.push(listener)
      if (listeners.length === 1) throw new Error('private registration details')
      return { async dispose() {
        if (++disposed === 1) throw new Error('private disposal details')
      } }
    },
  })
  t.after(() => host.experimental_dispose())
  const id = 'retry'
  const start = () => host.experimental_call('watch', { root, id })
  assert.equal(await start(), false)
  assert.equal(await start(), true)
  assert.equal(await host.experimental_call('unwatch', { id }), null)
  assert.equal(await start(), true)
  for (const send of listeners) await send({ kind: 'rescan-required' })
  assert.deepEqual(host.experimental_getSignals().map(event => event.payload), [{ id, kind: 'rescan-required' }])
  await host.experimental_dispose()
  assert.equal(disposed, 2)
})
