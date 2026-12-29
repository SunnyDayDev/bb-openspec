import assert from 'node:assert/strict'
import test from 'node:test'
import { createFakePluginHost } from '@get-bb/plugin-sdk/testing'
import manifest from '../package.json' with { type: 'json' }

test('the declared server loads and reloads without accessing a workspace', async t => {
  assert.equal(manifest.name, 'bb-plugin-openspec')
  const { bb, harness } = createFakePluginHost({ pluginId: 'openspec' })
  t.after(() => harness.lifecycle.dispose())

  const { default: plugin } = await import(new URL(manifest.bb.server, new URL('..', import.meta.url)).href)
  await plugin(bb)
  await harness.lifecycle.install()
  await harness.lifecycle.reload(plugin)
  assert.deepEqual(harness.inspection.sdk.calls, [])
  assert.deepEqual(harness.inspection.registrations.agentTools, [])
})
