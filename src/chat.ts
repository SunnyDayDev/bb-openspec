import { useComposer } from '@get-bb/plugin-sdk/app'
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

export function useChat(input: ReviewScope) {
  const composer = useComposer()
  const scope = composer.scope
  if (scope.kind !== 'thread' || scope.threadId !== input.threadId || scope.environmentId !== input.environmentId) return {}
  return {
    async insert(note: Annotation) {
      composer.insert([composer.text ? '\n' : '', marker(note), inline(note)], { at: 'end' })
      return true
    },
  }
}
