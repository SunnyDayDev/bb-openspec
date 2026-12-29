import { DocumentTab } from './document-tab.ts'
import { createElement, Fragment, useEffect, useMemo, useRef, useState } from 'react'
import {
  definePluginApp, experimental_useAppPanel, experimental_useRpcQuery, experimental_useTabVisible,
  useRpc, type ExperimentalThreadTabProps,
} from '@get-bb/plugin-sdk/app'
import type { Navigation } from './navigation.ts'
import type { DocumentMetadata } from './catalog.ts'
import { CatalogTree } from './catalog-tree.ts'
import { queries } from './activation.ts'
import { messages } from './messages.ts'

const text = messages()
const labels = text.activation
const catalogTab = { id: 'openspec', context: { kind: 'thread' }, availability: 'fixed' } as const
const documentTab = { id: 'document', context: { kind: 'thread' }, availability: 'action' } as const

interface Scope {
  threadId: string
  environmentId: string
}

function useVerified(input: Scope, refetch: () => Promise<void>, enabled = true) {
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

  return verified === input
}

function useRefresh(input: Scope, idle: boolean, refetch: () => Promise<void>) {
  useEffect(() => {
    if (!idle) return
    const timer = setInterval(() => { void refetch() }, 5000)
    return () => clearInterval(timer)
  }, [input, idle, refetch])
}

function useActivation({ threadId, environment }: ExperimentalThreadTabProps) {
  const environmentId = environment?.id ?? ''
  const enabled = !!threadId && !!environmentId
  const input = useMemo(() => ({ threadId, environmentId }), [threadId, environmentId])
  const { data, error, refetch, isFetching } = experimental_useRpcQuery({
    contract: queries, method: 'activation', input, enabled,
  })

  const ready = useVerified(input, refetch, enabled)
  const status = !enabled || error ? 'unavailable' : ready ? data : undefined
  return { status, input, enabled, refetch, fetching: isFetching }
}

function notice(message: string) {
  return createElement('div', { role: 'status', className: 'col-span-full text-muted-foreground text-xs' }, message)
}

interface BrowserProps {
  input: Scope
  scopeId: string
  documents: DocumentMetadata[]
  navigation: Navigation
  storageError: boolean
}

function CatalogBrowser({ input, scopeId, documents, navigation, storageError }: BrowserProps) {
  const rpc = useRpc<typeof queries>()
  const panel = experimental_useAppPanel()
  const [declined, setDeclined] = useState(false)
  const [choices, setChoices] = useState(navigation)
  const [warning, setWarning] = useState(storageError)
  const latest = useRef(0)

  async function update(next: Navigation) {
    setChoices(next)
    const request = ++latest.current
    try {
      const result = await rpc.call('saveNavigation', { ...input, scopeId, navigation: next })
      if (request === latest.current) setWarning(result !== 'saved')
    } catch {
      if (request === latest.current) setWarning(true)
    }
  }

  return createElement(Fragment, null,
    declined && notice(text.viewer.declined),
    warning && notice(text.catalog.storageError),
    createElement(CatalogTree, {
      documents, choices, update,
      open(file, title) {
        const params = { scopeId, path: file.path }
        setDeclined(!panel.openTab({
          tab: documentTab, key: JSON.stringify(params), params,
          title: text.viewer.title(title, file.change ?? text.catalog.specifications,
            file.kind === 'delta' ? text.catalog.specs : undefined),
        }))
      },
    }),
  )
}

function Inventory({ input }: { input: Scope }) {
  const visible = experimental_useTabVisible()
  const { data, error, refetch, isFetching } = experimental_useRpcQuery({
    contract: queries, method: 'catalog', input, enabled: visible,
  })
  const ready = useVerified(input, refetch, visible)
  useRefresh(input, visible && !isFetching, refetch)
  if (!ready) return notice(text.catalog.loading)
  if (error || !data || data === 'unavailable') return notice(labels.unavailable)
  if (!data.documents.length && !data.partial) return notice(text.catalog.empty)
  return createElement(Fragment, null,
    data.partial && notice(text.catalog.partial),
    data.documents.length > 0 && createElement(CatalogBrowser, {
      key: data.scopeId, input, ...data,
    }),
  )
}

export default definePluginApp(app => {
  app.slots.experimental_tab({
    ...catalogTab,
    icon: 'BookOpen',
    title: labels.title,
    layout: 'padded',
    useVisible(props: ExperimentalThreadTabProps) {
      const { status, enabled, refetch, fetching, input } = useActivation(props)
      useRefresh(input, enabled && !fetching, refetch)
      return status === 'empty' || status === 'detected'
    },
    component: function OpenSpecPanel(props: ExperimentalThreadTabProps) {
      const { status, input } = useActivation(props)
      if (status !== 'empty' && status !== 'detected') return notice(labels[status ?? 'loading'])
      return createElement('section', { className: 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-y-1 text-sm' },
        createElement('h2', { className: 'font-medium' }, text.settings.views.all),
        status === 'empty' ? notice(text.catalog.empty) :
          createElement(Inventory, { key: JSON.stringify(input), input }),
      )
    },
  })
  app.slots.experimental_tab({
    ...documentTab,
    title: text.viewer.launcher,
    layout: 'padded',
    icon: 'FileText',
    useVisible(props: ExperimentalThreadTabProps) {
      const { status } = useActivation(props)
      return status === 'detected' || status === 'empty'
    },
    run({ panel }) {
      panel.openTab({ tab: catalogTab })
    },
    component: DocumentTab,
  })
})
