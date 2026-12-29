import { useLayoutEffect, useMemo } from 'react'
import { queries } from './activation.ts'
import { useComposer, useRpc } from '@get-bb/plugin-sdk/app'
import type { Annotation, ReviewScope } from './annotation.ts'
import { draftReviews, marker, inline, rewrite } from './draft-review.ts'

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

  const draft = enabled ? composer.draft : undefined
  const pending = useMemo(() => draft && draftReviews(draft, input), [draft, input])
  if (!enabled) return {}
  return {
    pending,
    update(original: Annotation, next?: Annotation) {
      if (!ready()) return false
      composer.replace(current => rewrite(current, original, next))
      return true
    },
    async insert(note: Annotation) {
      if (!ready() || note.revision !== revision || note.scopeId !== input.scopeId ||
          note.path !== input.path || note.threadId !== input.threadId || note.environmentId !== input.environmentId) return false
      const fresh = await rpc.call('document', input)
      if (typeof fresh !== 'object' || fresh.revision !== revision || !ready()) return false
      composer.insert([composer.text ? '\n' : '', marker(note), inline(note), '\n'], { at: 'end' })
      return true
    },
  }
}
