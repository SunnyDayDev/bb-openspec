import type { Bookmark } from './reading-position.ts'
import { Markdown } from './markdown.ts'
import { classify } from './catalog.ts'
import { createElement as h, useEffect, useState } from 'react'
import { experimental_useAppPanel, experimental_useTabVisible, useRpc, type ExperimentalThreadActionTabProps } from '@get-bb/plugin-sdk/app'
import type { z } from 'zod'
import { documentParams, queries } from './activation.ts'
import { messages } from './messages.ts'

const { viewer: labels, catalog } = messages()
export const documentTab = { id: 'document', context: { kind: 'thread' }, availability: 'action' } as const
const bookmarks = new Map<string, Bookmark>()
const fragments = new Map<string, string>()
type Input = z.infer<typeof queries.document.input>
type Result = z.infer<typeof queries.document.output>

function identity({ threadId, environmentId, scopeId, path }: Input) {
  return JSON.stringify([threadId, environmentId, scopeId, path])
}

export function openDocument(panel: ReturnType<typeof experimental_useAppPanel>, input: Input, fragment?: string) {
  const { scopeId, path } = input
  const file = classify(path)
  if (!file) return false
  const params = { scopeId, path }
  const title = labels.title(file.capability ?? catalog[file.kind], file.change ?? catalog.specifications,
    file.kind === 'delta' ? catalog.specs : undefined)
  const id = identity(input)
  if (fragment) fragments.set(id, fragment)
  else fragments.delete(id)
  try {
    if (panel.openTab({ tab: documentTab, key: JSON.stringify(params), params, title })) return true
  } catch {
    // Surface the same safe error as a declined open.
  }
  fragments.delete(id)
  return false
}

export function closeDocument({ threadId, environment, params }: ExperimentalThreadActionTabProps) {
  const parsed = documentParams.safeParse(params)
  if (!parsed.success || !environment) return
  const id = identity({ threadId, environmentId: environment.id, ...parsed.data })
  bookmarks.delete(id)
  fragments.delete(id)
}

function status(message: string) {
  return h('div', { role: 'status', className: 'text-xs text-muted-foreground' }, message)
}

function Reader({ threadId, environmentId, path, scopeId }: Input) {
  const panel = experimental_useAppPanel()
  const id = identity({ threadId, environmentId, scopeId, path })
  const [bookmark] = useState<Bookmark>(() => bookmarks.get(id) ?? {})
  const rpc = useRpc<typeof queries>()
  const [result, setResult] = useState<Result>()
  useEffect(() => {
    bookmarks.set(id, bookmark)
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
  }, [bookmark, id, rpc, threadId, environmentId, path, scopeId])
  if (!result) return status(labels.loading)
  if (typeof result === 'string') return status(labels.unavailable)
  return h(Markdown, {
    ...result, path, bookmark, tasks: classify(path)?.kind === 'tasks',
    openDocument: (path, fragment) => openDocument(panel, { threadId, environmentId, scopeId, path }, fragment),
    takeFragment() {
      const fragment = fragments.get(id)
      fragments.delete(id)
      return fragment
    },
  })
}

export function DocumentTab({ threadId, environment, params }: ExperimentalThreadActionTabProps) {
  if (!experimental_useTabVisible()) return null
  const parsed = documentParams.safeParse(params)
  if (!parsed.success || !environment || !threadId) return status(labels.unavailable)
  const input = { threadId, environmentId: environment.id, ...parsed.data }
  return h(Reader, { ...input, key: identity(input) })
}
