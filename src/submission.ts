import type { PluginComposerApi } from '@get-bb/plugin-sdk/app'
import { useLayoutEffect, useMemo, useReducer, useRef } from 'react'
import type { Annotation } from './annotation.ts'

type Composer = Pick<PluginComposerApi, 'key' | 'isSubmitting' | 'onSubmitted'>
type Pending = { attempt?: Annotation[], recovery: Annotation[] }
export type SubmissionMemory = { submissions?: Map<string, Pending> }

export function useSubmission(memory: SubmissionMemory, composer?: Composer, live: Annotation[] = []) {
  const [, refresh] = useReducer(value => value + 1, 0)
  const key = composer?.key
  const submitting = composer?.isSubmitting
  const state = useMemo<Pending>(() => key && memory.submissions?.get(key) || { recovery: [] }, [memory, key])
  const previous = useRef<Annotation[]>([])
  const recent = useRef<string[]>([])
  const { attempt, recovery } = state

  useLayoutEffect(() => {
    previous.current = []
    recent.current = []
    if (!composer || !key) return
    const submissions = memory.submissions ??= new Map()
    submissions.set(key, state)
    let active = true
    const dispose = composer.onSubmitted(() => {
      if (!active || composer.key !== key) return
      // An empty attempt prevents recapture while BB still reports isSubmitting.
      if (state.attempt) state.attempt = []
      else {
        const sent = new Set(recent.current)
        state.recovery = state.recovery.filter(note => !sent.has(note.id))
      }
      recent.current = []
      previous.current = []
      refresh()
    })
    return () => {
      active = false
      dispose()
      if (!state.attempt?.length && !state.recovery.length) submissions.delete(key)
    }
  }, [composer, key, memory, state])

  const ids = new Set(live.map(note => note.id))
  const absent = (note: Annotation) => !ids.has(note.id)
  useLayoutEffect(() => {
    if (!key) return
    if (submitting && !attempt) {
      recent.current = []
      state.attempt = live.length ? live : previous.current
      refresh()
    }
    if (!submitting) {
      // Once the draft changes again a later acceptance can refer to another message.
      if (previous.current !== live) recent.current = []
      previous.current = live
      const lost = [...recovery, ...attempt ?? []].filter(absent)
      if (attempt || lost.length !== recovery.length) {
        recent.current = attempt?.map(note => note.id) ?? []
        delete state.attempt
        state.recovery = lost
        refresh()
      }
    }
  }, [live, key, submitting, attempt, recovery, state])

  const recovering = useMemo(() => [...recovery, ...attempt ?? []].filter(absent), [recovery, attempt, live])
  return {
    submitting,
    recovering,
    dismiss(id: string) {
      state.recovery = state.recovery.filter(note => note.id !== id)
      refresh()
    },
  }
}
