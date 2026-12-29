import assert from 'node:assert/strict'
import test from 'node:test'
import { createFakePluginHost } from '@get-bb/plugin-sdk/testing'
import manifest from '../package.json' with { type: 'json' }
import plugin from '../src/server.ts'

test('the declared server loads and reloads without accessing a workspace', async t => {
  assert.equal(manifest.name, 'bb-plugin-openspec')
  const { bb, harness } = createFakePluginHost({ pluginId: 'openspec' })
  t.after(() => harness.lifecycle.dispose())

  assert.equal(manifest.bb.server, './src/server.ts')
  await plugin(bb)
  await harness.lifecycle.install()
  await harness.lifecycle.reload(plugin)
  assert.deepEqual(harness.inspection.sdk.calls, [])
  assert.deepEqual(harness.inspection.registrations.agentTools, [])
})
