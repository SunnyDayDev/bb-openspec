import { discover } from '../src/discovery.ts'
import assert from 'node:assert/strict'
import { stat, chmod, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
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
    catalog: () => host.experimental_call('catalog', { root }),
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
