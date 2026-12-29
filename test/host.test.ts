import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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
