import { useLayoutEffect, useMemo } from 'react'
import { queries } from './activation.ts'
import { useComposer, useRpc } from '@get-bb/plugin-sdk/app'
import type { Annotation, ReviewScope } from './annotation.ts'
import { reviewProvider } from './review-marker.ts'
import { messages } from './messages.ts'

export const reviewIcon = 'openspec-review'

function marker(note: Annotation) {
  const { id, scopeId, revision, quote } = note
  const chars = Array.from(quote.trim().replace(/\s+/gu, ' '))
  const preview = chars.slice(0, 36).join('') + (chars.length > 36 ? '…' : '')
  return {
    kind: 'plugin' as const, pluginId: 'openspec', provider: reviewProvider.id, icon: reviewIcon,
    id: ['v1', id, scopeId, revision].join('.'), label: messages().review.label(preview),
    from: 0, to: 0,
  }
}

function inline({ path, start, end, section, quote, comment, visible }: Annotation) {
  return ' ' + JSON.stringify({ path, start, end, section: section ?? undefined, quote, comment, visible })
}

export function useChat(input: ReviewScope, revision?: string) {
  const composer = useComposer()
  const rpc = useRpc<typeof queries>()
  const key = composer.key
  function matches() {
    const scope = composer.scope
    return composer.key === key && scope.kind === 'thread' &&
      scope.threadId === input.threadId && scope.environmentId === input.environmentId
  }
  const enabled = matches()
  const lifetime = useMemo(() => ({ active: false }), [input, revision, enabled, composer, key])
  useLayoutEffect(() => {
    lifetime.active = true
    return () => { lifetime.active = false }
  }, [lifetime])

  function ready() {
    return lifetime.active && matches() && !composer.isSubmitting
  }

  if (!enabled) return {}
  return {
    async insert(note: Annotation) {
      if (!ready() || note.revision !== revision || note.scopeId !== input.scopeId ||
          note.path !== input.path || note.threadId !== input.threadId || note.environmentId !== input.environmentId) return false
      const fresh = await rpc.call('document', input)
      if (typeof fresh !== 'object' || fresh.revision !== revision || !ready()) return false
      composer.insert([composer.text ? '\n' : '', marker(note), inline(note)], { at: 'end' })
      return true
    },
  }
}
