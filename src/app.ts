import { createElement } from 'react'
import {
  definePluginApp, experimental_useRpcQuery, type ExperimentalThreadTabProps,
} from '@get-bb/plugin-sdk/app'
import { queries } from './activation.ts'
import { messages } from './messages.ts'

const labels = messages().activation

function useActivation({ threadId, environment }: ExperimentalThreadTabProps) {
  const environmentId = environment?.id ?? ''
  const enabled = !!threadId && !!environmentId
  const query = experimental_useRpcQuery({
    contract: queries, method: 'activation', input: { threadId, environmentId }, enabled,
  })
  return !enabled || query.error ? 'unavailable' : query.data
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
      const status = useActivation(props)
      return status === 'empty' || status === 'detected'
    },
    component: function OpenSpecPanel(props: ExperimentalThreadTabProps) {
      const status = useActivation(props)
      return createElement('div', { role: 'status' }, labels[status ?? 'loading'])
    },
  })
})
