import type { PluginComposerApi } from '@get-bb/plugin-sdk/app'
import { useLayoutEffect, useReducer, useRef } from 'react'
import type { Annotation } from './annotation.ts'

type Composer = Pick<PluginComposerApi, 'key' | 'isSubmitting' | 'onSubmitted'>
type Attempt = { key: string, notes: Annotation[] }
export type SubmissionMemory = { attempt?: Attempt, recovery?: Attempt }

export function useSubmission(memory: SubmissionMemory, composer?: Composer, live: Annotation[] = []) {
  const [, refresh] = useReducer(value => value + 1, 0)
  const previous = useRef<Attempt | undefined>(undefined)
  const key = composer?.key
  const submitting = composer?.isSubmitting
  const attempt = memory.attempt?.key === key ? memory.attempt : undefined
  const recovery = memory.recovery?.key === key ? memory.recovery : undefined

  function absent(notes: Annotation[]) {
    const ids = new Set(live.map(note => note.id))
    return notes.filter(note => !ids.has(note.id))
  }

  useLayoutEffect(() => {
    if (!key) {
      previous.current = undefined
      return
    }
    if (submitting && !attempt) {
      const notes = live.length || previous.current?.key !== key ? live : previous.current.notes
      memory.attempt = { key, notes }
      refresh()
    }
    if (!submitting) {
      previous.current = { key, notes: live }
      const lost = absent([...(recovery?.notes ?? []), ...(attempt?.notes ?? [])])
      if (attempt || lost.length !== (recovery?.notes.length ?? 0)) {
        delete memory.attempt
        memory.recovery = lost.length ? { key, notes: lost } : undefined
        refresh()
      }
    }
  }, [live, key, submitting, attempt, recovery, memory])

  return {
    submitting,
    recovering: absent([...(recovery?.notes ?? []), ...(attempt?.notes ?? [])]),
    dismiss(id: string) {
      if (!recovery || memory.recovery !== recovery) return
      recovery.notes = recovery.notes.filter(note => note.id !== id)
      refresh()
    },
  }
}
