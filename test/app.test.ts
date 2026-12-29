import assert from 'node:assert/strict'
import test from 'node:test'
import { loadPluginApp } from '@get-bb/plugin-sdk/testing/app'
import manifest from '../package.json' with { type: 'json' }

test('the app loads in BB without adding demo navigation or commands', async () => {
  assert.equal(manifest.bb.app, './src/app.ts')
  const app = await loadPluginApp(() => import('../src/app.ts'))
  assert.deepEqual(app.navPanels, [])
  assert.deepEqual(app.commands, [])
})
