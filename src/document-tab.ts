import { Markdown } from './markdown.ts'
import { classify } from './catalog.ts'
import { createElement as h, useEffect, useState } from 'react'
import { experimental_useTabVisible, useRpc, type ExperimentalThreadActionTabProps } from '@get-bb/plugin-sdk/app'
import type { z } from 'zod'
import { documentParams, queries } from './activation.ts'
import { messages } from './messages.ts'

const labels = messages().viewer
type Input = z.infer<typeof queries.document.input>
type Result = z.infer<typeof queries.document.output>

function status(message: string) {
  return h('div', { role: 'status', className: 'text-xs text-muted-foreground' }, message)
}

function Reader({ threadId, environmentId, path, scopeId }: Input) {
  const rpc = useRpc<typeof queries>()
  const [result, setResult] = useState<Result>()
  useEffect(() => {
    let active = true
    let pending = false
    async function refresh() {
      if (pending) return
      pending = true
      try {
        const next = await rpc.call('document', { threadId, environmentId, path, scopeId })
        if (active) setResult(next)
      } catch {
        if (active) setResult('unavailable')
      } finally {
        pending = false
      }
    }
    void refresh()
    const timer = setInterval(refresh, 5000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [rpc, threadId, environmentId, path, scopeId])
  if (!result) return status(labels.loading)
  if (result === 'unavailable') return status(labels.unavailable)
  return h(Markdown, { ...result, tasks: classify(path)?.kind === 'tasks' })
}

export function DocumentTab({ threadId, environment, params }: ExperimentalThreadActionTabProps) {
  if (!experimental_useTabVisible()) return null
  const parsed = documentParams.safeParse(params)
  if (!parsed.success || !environment || !threadId) return status(labels.unavailable)
  const input = { threadId, environmentId: environment.id, ...parsed.data }
  return h(Reader, { ...input, key: JSON.stringify(input) })
}
