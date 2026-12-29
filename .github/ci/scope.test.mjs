import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { decide } from './scope.mjs'

test('CI selection with a real commit graph and simulated Actions responses', async t => {
  const cwd = process.cwd()
  const dir = mkdtempSync(join(tmpdir(), 'spec-ci-'))
  // A local Git hook may export paths to the developer's repository or index.
  for (const key of ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE',
    'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES']) {
    delete process.env[key]
  }
  process.chdir(dir)
  t.after(() => {
    process.chdir(cwd)
    rmSync(dir, { recursive: true })
  })
  function git(...args) {
    return execFileSync('git', args, { encoding: 'utf8' }).trim()
  }
  function commit() {
    git('add', '-A')
    git('-c', 'user.name=CI', '-c', 'user.email=ci@example.invalid',
      'commit', '--no-gpg-sign', '-qm', 'Fixture')
    return git('rev-parse', 'HEAD')
  }
  git('init', '-qb', 'main')
  git('config', '--local', 'core.hooksPath', '.disabled-hooks')
  writeFileSync('code', 'old')
  const base = commit()
  writeFileSync('code', 'new')
  const before = commit()
  mkdirSync('openspec')
  writeFileSync('openspec/spec.md', 'delta')
  const head = commit()
  renameSync('code', 'openspec/code')
  const movedIn = commit()
  renameSync('openspec/code', 'outside\nopenspec-file')
  const movedOut = commit()
  git('checkout', '-qb', 'specs', base)
  mkdirSync('openspec', { recursive: true })
  writeFileSync('openspec/spec.md', 'delta')
  const specs = commit()

  const payload = {
    number: 7, action: 'synchronize', before,
    pull_request: { base: { sha: base }, head: { sha: head } },
  }
  const run = {
    id: 8, run_attempt: 2, display_title: `PR #7 on ${base}`, head_sha: before,
    event: 'pull_request', status: 'completed', conclusion: 'success',
  }
  function history(overrides = {}, step = 'Run code checks', conclusion = 'success') {
    return path => {
      if (path === 'workflows/test.yml/runs?event=pull_request&head_sha=' + before + '&per_page=100') {
        return { workflow_runs: [{ ...run, ...overrides }] }
      }
      assert.equal(path, 'runs/8/attempts/2/jobs')
      return { jobs: [{ name: 'PR checks', conclusion: 'success', steps: [{ name: step, conclusion }] }] }
    }
  }
  const push = (before, after) => decide('push', { before, after }).scope
  const pr = (request, changes = {}) => decide('pull_request', { ...payload, ...changes }, request).scope
  await t.test('push compares the complete range and both sides of renames', () => {
    assert.equal(push(before, head), 'specs')
    assert.equal(push(base, head), 'full')
    assert.equal(push(head, movedIn), 'full')
    assert.equal(push(movedIn, movedOut), 'full')
  })
  await t.test('spec-only PR needs no prior run', () => {
    assert.equal(pr(null, { pull_request: { base: { sha: base }, head: { sha: specs } } }), 'specs')
  })
  await t.test('only a successful check on the previous PR revision qualifies', () => {
    assert.deepEqual(decide('pull_request', payload, history()), {
      scope: 'reuse', run: run.id, before, base,
    })
    assert.equal(pr(history({}, 'Reuse code checks')), 'reuse')
    assert.equal(pr(history(), { action: 'opened' }), 'full')
    assert.equal(pr(history(), { forced: true }), 'full')
    assert.equal(pr(history(), { before: base }), 'full')
    for (const mismatch of [
      { display_title: `PR #8 on ${base}` }, { display_title: `PR #7 on ${specs}` },
      { head_sha: base }, { event: 'push' }, { conclusion: 'failure' }, { status: 'in_progress' },
    ]) assert.equal(pr(history(mismatch)), 'full')
    assert.equal(pr(history({}, 'Validate specs')), 'full')
    assert.equal(pr(history({}, 'Run code checks', 'skipped')), 'full')
    assert.equal(pr(() => ({ workflow_runs: [] })), 'full')
  })
  await t.test('a new target revision invalidates evidence even with the same merge base', () => {
    const changed = { base: { sha: specs }, head: { sha: head } }
    assert.equal(pr(history(), { pull_request: changed }), 'full')
  })
  await t.test('unknown history, rewrites, empty diffs and API errors fail closed', () => {
    assert.equal(push(head, head), 'full')
    assert.equal(push('0'.repeat(40), head), 'full')
    assert.equal(push('a'.repeat(40), head), 'full')
    assert.equal(push(head, before), 'full')
    assert.equal(pr(history(), { before: specs }), 'full')
    assert.equal(pr(() => { throw Error('API unavailable') }), 'full')
  })
})
