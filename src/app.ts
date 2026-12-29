import { createElement, useEffect, useMemo, useState } from 'react'
import {
  definePluginApp, experimental_useRpcQuery, type ExperimentalThreadTabProps,
} from '@get-bb/plugin-sdk/app'
import { queries } from './activation.ts'
import { messages } from './messages.ts'

const labels = messages().activation

function useActivation({ threadId, environment }: ExperimentalThreadTabProps) {
  const environmentId = environment?.id ?? ''
  const enabled = !!threadId && !!environmentId
  const input = useMemo(() => ({ threadId, environmentId }), [threadId, environmentId])
  const { data, error, refetch, isFetching } = experimental_useRpcQuery({
    contract: queries, method: 'activation', input, enabled,
  })

  // Even a fresh BB cache entry can predate a worktree switch.
  const [verified, setVerified] = useState<typeof input>()
  useEffect(() => {
    if (!enabled) return
    let current = true
    void refetch().then(() => {
      if (current) setVerified(input)
    })
    return () => { current = false }
  }, [input, enabled, refetch])

  const status = !enabled || error ? 'unavailable' : verified === input ? data : undefined
  return { status, enabled, refetch, fetching: isFetching }
}

export default definePluginApp(app => {
  app.slots.experimental_tab({
    id: 'openspec',
    context: { kind: 'thread' },
    availability: 'fixed',
    icon: 'BookOpen',
    title: labels.title,
    layout: 'padded',
    useVisible(props: ExperimentalThreadTabProps) {
      const { status, enabled, refetch, fetching } = useActivation(props)
      useEffect(() => {
        if (!enabled || fetching) return
        const timer = setInterval(() => { void refetch() }, 5000)
        return () => clearInterval(timer)
      }, [enabled, fetching, refetch, props.threadId, props.environment?.id])
      return status === 'empty' || status === 'detected'
    },
    component: function OpenSpecPanel(props: ExperimentalThreadTabProps) {
      const { status } = useActivation(props)
      return createElement('div', { role: 'status' }, labels[status ?? 'loading'])
    },
  })
})
