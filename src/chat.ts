import { useSubmission, type SubmissionMemory } from './submission.ts'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { queries } from './activation.ts'
import { useComposer, useRpc } from '@get-bb/plugin-sdk/app'
import { reviewPath, type Annotation, type ReviewScope } from './annotation.ts'
import { draftReviews, isLegacyMarker, portableMarker, matchesReview, rewrite } from './draft-review.ts'

export function useChat(input: ReviewScope, memory: SubmissionMemory, revision?: string, fileId?: string) {
  const composer = useComposer()
  const rpc = useRpc<typeof queries>()
  const key = composer.key
  function matches() {
    const scope = composer.scope
    return composer.key === key && scope.kind === 'thread' &&
      scope.threadId === input.threadId && scope.environmentId === input.environmentId
  }
  const enabled = matches()
  const lifetime = useMemo(() => ({ active: false }), [input, revision, fileId, enabled, composer, key])
  useLayoutEffect(() => {
    lifetime.active = true
    return () => { lifetime.active = false }
  }, [lifetime])

  function ready() {
    return lifetime.active && matches() && !composer.isSubmitting
  }

  const [failed, setFailed] = useState(false)
  const request = useRef(0)
  async function attach() {
    const attempt = ++request.current
    setFailed(false)
    try {
      const result = await rpc.call('updateSession', { ...input, action: 'review' })
      if (attempt === request.current) setFailed(result !== 'saved')
    } catch {
      if (attempt === request.current) setFailed(true)
    }
  }

  const draft = enabled ? composer.draft : undefined
  const pending = useMemo(() => draft && draftReviews(draft, input, fileId), [draft, input, fileId])
  const submission = useSubmission(memory, enabled ? composer : undefined, pending)
  if (!enabled) return {}
  return {
    ...submission,
    pending,
    retry: failed ? attach : undefined,
    reconcile(changes: { original: Annotation, next: Annotation }[]) {
      if (!ready()) return false
      composer.replace(current => {
        let draft = current
        for (const { original, next } of changes) draft = { ...draft, ...rewrite(draft, original, next, 'relocate') }
        return draft
      })
      return true
    },
    update(original: Annotation, next?: Annotation) {
      if (!ready()) return false
      composer.replace(current => rewrite(current, original, next))
      return true
    },
    async insert(note: Annotation) {
      if (!ready() || (!note.current && !note.outdated && note.revision !== revision) || note.scopeId !== input.scopeId ||
          reviewPath(note) !== input.path || note.threadId !== input.threadId || note.environmentId !== input.environmentId) return false
      const fresh = await rpc.call('document', input)
      if (!ready()) return false
      if (revision === 'missing') {
        if (fresh !== 'missing' || !note.outdated) return false
      } else if (typeof fresh !== 'object' || fresh.revision !== revision || fresh.fileId !== fileId) return false
      const pill = portableMarker(note)
      if (composer.draft.mentions.some(m => matchesReview(m, note.id))) return false
      const lastLine = composer.text.lastIndexOf('\n') + 1
      const legacy = composer.draft.mentions.some(m => m.from >= lastLine && isLegacyMarker(m))
      const separator = legacy ? '\n' : composer.text && !/\s$/.test(composer.text) ? ' ' : ''
      composer.insert([separator, pill], { at: 'end' })
      if (revision !== 'missing') void attach()
      return true
    },
  }
}
