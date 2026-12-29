import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync } from 'node:fs'

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: 'pipe' }).trimEnd()
}

function valid(sha) {
  return /^[a-f0-9]{40}$/.test(sha) && !/^0+$/.test(sha)
}

function diff(from, to) {
  if (!valid(from) || !valid(to)) throw Error('Missing revision')
  git('merge-base', '--is-ancestor', from, to)
  // Show renames as both deletion and addition. NUL separates even multiline names.
  const paths = git('diff', '--name-only', '--no-renames', '-z', from, to, '--').split('\0')
  if (paths.pop() !== '' || !paths.length) throw Error('Empty or incomplete diff')
  return paths.every(path => path.startsWith('openspec/')) ? 'specs' : 'full'
}

function api(path) {
  return JSON.parse(execFileSync('gh', ['api', `repos/${process.env.GITHUB_REPOSITORY}/actions/${path}`],
    { encoding: 'utf8', timeout: 15000 }))
}

function previousRun(number, base, before, request) {
  const { workflow_runs } = request(`workflows/test.yml/runs?event=pull_request&head_sha=${before}&per_page=100`)
  const title = `PR #${number} on ${base}`
  const run = workflow_runs.find(item => item.display_title === title &&
    item.head_sha === before && item.event === 'pull_request')
  if (run?.status !== 'completed' || run.conclusion !== 'success') return
  const { jobs } = request(`runs/${run.id}/attempts/${run.run_attempt}/jobs`)
  const job = jobs.find(item => item.name === 'PR checks' && item.conclusion === 'success')
  const step = job?.steps.find(item => item.conclusion === 'success' &&
    (item.name === 'Run code checks' || item.name === 'Reuse code checks'))
  if (step) return run.id
}

export function decide(event, payload, request = api) {
  try {
    return select(event, payload, request)
  } catch {
    console.warn('Cannot verify history or CI evidence. Running all checks.')
    return { scope: 'full' }
  }
}

function select(event, payload, request) {
  const { before, after, pull_request: pr, number, action } = payload
  if (event === 'push') {
    return { scope: payload.forced ? 'full' : diff(before, after) }
  }
  if (event !== 'pull_request') return { scope: 'full' }
  const base = pr.base.sha
  const head = pr.head.sha
  if (!valid(base) || !valid(head)) return { scope: 'full' }
  const fork = git('merge-base', '--all', base, head)
  if (!valid(fork)) return { scope: 'full' }
  if (diff(fork, head) === 'specs') return { scope: 'specs' }
  if (action === 'synchronize' && !payload.forced && diff(before, head) === 'specs' &&
      git('merge-base', '--all', base, before) === fork) {
    const run = previousRun(number, base, before, request)
    if (run) return { scope: 'reuse', run, before, base }
  }
  return { scope: 'full' }
}

if (import.meta.main) {
  const payload = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH))
  const { scope, run, before, base } = decide(process.env.GITHUB_EVENT_NAME, payload)
  const url = `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${run}`
  const summary = {
    full: 'Full checks selected.',
    specs: 'Only openspec/ changed. Code checks skipped.',
    reuse: `Reusing [successful code checks](${url}) for \`${before}\` against base \`${base}\`.`,
  }[scope]
  console.log(summary)
  if (scope === 'reuse') appendFileSync(process.env.GITHUB_OUTPUT, `evidence=${summary}\n`)
  else appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n')
  appendFileSync(process.env.GITHUB_OUTPUT, `scope=${scope}\n`)
}
