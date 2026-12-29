import assert from 'node:assert/strict'
import test from 'node:test'
import { experimental_scanPublicSdkOnly } from '@get-bb/plugin-sdk/testing'

test('only public SDK imports and declared libraries are used', () => {
  const scan = experimental_scanPublicSdkOnly(process.cwd(), { allow: [/^react$/, /^@lezer\/(markdown|common)$/] })
  assert.deepEqual(scan.privateDependencies, [])
  const testOnly = new Set(['jsdom', '@testing-library/react'])
  assert.deepEqual(scan.violations.filter(({ file, specifier, reason }) =>
    !(file.startsWith('test/') && reason === 'outside-allowlist' && testOnly.has(specifier))
  ), [])
})
