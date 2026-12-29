import assert from 'node:assert/strict'
import test from 'node:test'
import { experimental_scanPublicSdkOnly } from '@get-bb/plugin-sdk/testing'

test('source and tests only use public SDK imports and package-local modules', () => {
  const scan = experimental_scanPublicSdkOnly(process.cwd())
  assert.deepEqual(scan.privateDependencies, [])
  assert.deepEqual(scan.violations, [])
})
