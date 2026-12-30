import { useChat } from './chat.ts'
import { sourceMap } from './selection.ts'
import { useReview, type Review, type ReviewMemory } from './review.ts'
import { refreshButton, useVerified } from './refresh.ts'
import type { Bookmark } from './reading-position.ts'
import { Markdown, type DocumentTarget } from './markdown.ts'
import { classify } from './catalog.ts'
import { createElement as h, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { experimental_copyToClipboard, experimental_useAppPanel, experimental_useTabVisible, experimental_useRpcQuery, type ExperimentalThreadActionTabProps } from '@get-bb/plugin-sdk/app'
import type { z } from 'zod'
import { documentParams, queries } from './activation.ts'
import { messages } from './messages.ts'

const { viewer: labels, catalog } = messages()
export const documentTab = { id: 'document', context: { kind: 'thread' }, availability: 'action' } as const
const tabs = new Map<string, { bookmark: Bookmark, memory: ReviewMemory }>()
const targets = new Map<string, DocumentTarget>()
type Input = z.infer<typeof queries.document.input>

function identity({ threadId, environmentId, scopeId, path }: Input) {
  return JSON.stringify([threadId, environmentId, scopeId, path])
}

export function openDocument(panel: ReturnType<typeof experimental_useAppPanel>, input: Input, target?: DocumentTarget) {
  const { scopeId, path } = input
  const file = classify(path)
  if (!file) return false
  const params = { scopeId, path }
  const title = labels.title(file.capability ?? catalog[file.kind], file.change ?? catalog.specifications,
    file.kind === 'delta' ? catalog.specs : undefined)
  const id = identity(input)
  if (target) targets.set(id, target)
  else targets.delete(id)
  try {
    if (panel.openTab({ tab: documentTab, key: JSON.stringify(params), params, title })) return true
  } catch {
    // Surface the same safe error as a declined open.
  }
  targets.delete(id)
  return false
}

export function closeDocument({ threadId, environment, params }: ExperimentalThreadActionTabProps) {
  const parsed = documentParams.safeParse(params)
  if (!parsed.success || !environment) return
  const id = identity({ threadId, environmentId: environment.id, ...parsed.data })
  tabs.delete(id)
  targets.delete(id)
}

function status(message: string) {
  return h('div', { role: 'status', className: 'text-xs text-muted-foreground' }, message)
}

function transfer(input: Input, fileId: string, target: ReviewMemory) {
  function belongs(note: NonNullable<ReviewMemory['draft']>['note']) {
    return note.fileId === fileId && note.scopeId === input.scopeId &&
      note.threadId === input.threadId && note.environmentId === input.environmentId
  }
  for (const { memory } of tabs.values()) {
    if (memory === target) continue
    const moved = memory.notes?.filter(belongs)
    if (moved?.length) {
      target.notes = [...target.notes ?? [], ...moved]
      memory.notes = memory.notes?.filter(note => !belongs(note))
    }
    if (!target.draft && memory.draft && belongs(memory.draft.note)) {
      target.draft = memory.draft
      delete memory.draft
    }
  }
}

const missingSource = sourceMap('', '')

function MissingReviews({ review }: { review: Review }) {
  return useReview(useRef(null), missingSource, [], review).controls
}

function Reader({ threadId, environmentId, path, scopeId }: Input) {
  const panel = experimental_useAppPanel()
  const id = identity({ threadId, environmentId, scopeId, path })
  const [tab] = useState(() => tabs.get(id) ?? { bookmark: {}, memory: {} })
  useEffect(() => { tabs.set(id, tab) }, [id, tab])
  const input = useMemo(() => ({ threadId, environmentId, path, scopeId }), [threadId, environmentId, path, scopeId])
  const { data, error, refetch, isFetching } = experimental_useRpcQuery({ contract: queries, method: 'document', input })
  const ready = useVerified(input, refetch)
  const result = error ? 'unavailable' : ready ? data : undefined
  const [last, setLast] = useState<{ source: string, revision: string }>()
  const snapshot = result === 'temporary' ? last : typeof result === 'object' ? result : undefined
  const fileId = typeof result === 'object' ? result.fileId : undefined
  const [checked, setChecked] = useState<string>()
  useLayoutEffect(() => {
    if (fileId) transfer(input, fileId, tab.memory)
    setChecked(fileId)
  }, [input, fileId, tab])
  const chat = useChat(input, tab.memory, typeof result === 'object' ? result.revision : result === 'missing' ? 'missing' : undefined, fileId)
  useEffect(() => {
    if (snapshot?.revision !== last?.revision) setLast(snapshot)
  }, [snapshot, last])
  if (!result || (fileId && checked !== fileId)) return status(labels.loading)
  const refresh = refreshButton(refetch, isFetching)
  const review = { ...chat, fileId, scope: input, memory: tab.memory, copy: experimental_copyToClipboard }
  if (!snapshot) {
    const message = result === 'missing' ? labels.missing : labels.unavailable
    return h('div', { className: 'flex h-full flex-col gap-1 p-2' },
      h('div', { className: 'flex items-center gap-1' }, status(message), refresh),
      result === 'missing' && h(MissingReviews, { review }))
  }
  return h(Markdown, {
    refresh, review, stale: result === 'temporary',
    ...snapshot, path, bookmark: tab.bookmark, tasks: classify(path)?.kind === 'tasks',
    openDocument: (path, fragment) => openDocument(panel, { threadId, environmentId, scopeId, path }, fragment),
    takeTarget() {
      const target = targets.get(id)
      targets.delete(id)
      return target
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
