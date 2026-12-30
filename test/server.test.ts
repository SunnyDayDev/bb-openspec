import assert from 'node:assert/strict'
import test from 'node:test'
import { createFakePluginHost } from '@get-bb/plugin-sdk/testing'
import manifest from '../package.json' with { type: 'json' }
import plugin from '../src/server.ts'
import { definePreferences } from '../src/bb-settings.ts'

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

test('server registers native catalog settings with first-use defaults and readable options', async t => {
  const { bb, harness } = createFakePluginHost({ pluginId: 'openspec' })
  t.after(() => harness.lifecycle.dispose())
  plugin(bb)
  const fields = harness.inspection.registrations.settingsDescriptors
  assert.deepEqual(Object.keys(fields).sort(), ['attachOnAgentEdit', 'attachOnReview', 'defaultSort', 'defaultView'])
  for (const [key, field] of Object.entries(fields)) {
    assert.ok(field.label.trim())
    if (field.type === 'select') {
      assert.equal(field.default, key === 'defaultView' ? 'current' : 'newest')
      assert.deepEqual(field.options.map(option => field.experimental_optionLabels?.[option]),
        key === 'defaultView' ? ['Current session', 'All specs'] : ['Newest first', 'Oldest first', 'Name A–Z', 'Name Z–A'])
    } else {
      assert.equal(field.type, 'boolean')
      assert.equal(field.default, true)
    }
  }
})

test('the settings adapter reads saved BB values again for each action', async t => {
  const { bb, harness } = createFakePluginHost({
    pluginId: 'openspec',
    settings: { defaultView: 'all', attachOnReview: false },
  })
  t.after(() => harness.lifecycle.dispose())

  const { read } = definePreferences(bb.settings)
  assert.deepEqual(await read(), {
    defaultView: 'all', defaultSort: 'newest', attachOnAgentEdit: true, attachOnReview: false,
  })
  await harness.behavior.setSettings({ defaultSort: 'name', attachOnAgentEdit: false })
  assert.deepEqual(await read(), {
    defaultView: 'all', defaultSort: 'name', attachOnAgentEdit: false, attachOnReview: false,
  })
})

test('review provider never discloses data through search or copied IDs', async t => {
  const { bb, harness } = createFakePluginHost({ pluginId: 'openspec' })
  t.after(() => harness.lifecycle.dispose())
  plugin(bb)
  const provider = harness.inspection.registrations.mentionProviders.find(item => item.id === 'review')
  assert.ok(provider)
  const id = ['v1', crypto.randomUUID(), 'a'.repeat(64), 'b'.repeat(64)].join('.')
  for (const threadId of ['origin', 'other', null]) {
    assert.deepEqual(await provider.search({ threadId, projectId: null, query: id, trigger: '@',
      experimental_signal: new AbortController().signal }), [])
    assert.deepEqual(await provider.resolve(id), { context: 'OpenSpec marker. Review content is visible in the message.' })
  }
  await assert.rejects(async () => provider.resolve('../secret'), /^Error: Invalid OpenSpec review marker\.$/)
  assert.deepEqual(harness.inspection.sdk.calls, [])
})

test('portable reviews supply only their own quoted context without lookup', async t => {
  const { encodeSnapshot } = await import('../src/snapshot.ts')
  const { bb, harness } = createFakePluginHost({ pluginId: 'openspec' })
  t.after(() => harness.lifecycle.dispose())
  plugin(bb)
  const provider = harness.inspection.registrations.mentionProviders.find(item => item.id === 'review')!
  const note = { id: crypto.randomUUID(), scopeId: 'a'.repeat(64), revision: 'd'.repeat(64),
    section: 'Sync', path: 'openspec/specs/a/spec.md', quote: 'word',
    start: { line: 1, column: 1, offset: 0 }, end: { line: 1, column: 5, offset: 4 } }
  const context = 'OpenSpec review: "openspec/specs/a/spec.md" 1:1–1:5 · Section: "Sync" · Quote: "word"'
  assert.deepEqual(await provider.resolve(encodeSnapshot(note)), { context })
  assert.deepEqual(await provider.resolve(encodeSnapshot({ ...note, comment: 'why?' })), { context: context + ' · Comment: "why?"' })
  await assert.rejects(async () => provider.resolve('v4.malformed'), /Invalid OpenSpec review marker/)
  assert.deepEqual(harness.inspection.sdk.calls, [])
})
