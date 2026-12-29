import assert from 'node:assert/strict'
import test from 'node:test'
import { experimental_scanPublicSdkOnly } from '@get-bb/plugin-sdk/testing'

test('only public SDK imports and declared libraries are used', () => {
  const scan = experimental_scanPublicSdkOnly(process.cwd(), { allow: [/^react$/, /^@lezer\/(markdown|common)$/] })
  assert.deepEqual(scan.privateDependencies, [])
  // The SDK recognizes *.test.ts, but the shared fixture and opt-in measurement
  // also live under test/ and stay outside the default test runner's glob.
  const testOnly = new Set([
    'jsdom', '@testing-library/react',
    '@get-bb/plugin-sdk/testing', '@get-bb/plugin-sdk/testing/host', '@get-bb/plugin-sdk/testing/app',
  ])
  assert.deepEqual(scan.violations.filter(({ file, specifier, reason }) =>
    !(file.startsWith('test/') && reason === 'outside-allowlist' && testOnly.has(specifier))
  ), [])
})
