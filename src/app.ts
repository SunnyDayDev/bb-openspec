import { refreshButton } from './refresh.ts'
import { closeDocument, DocumentTab, documentTab, openDocument } from './document-tab.ts'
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

function useActivation({ threadId, environment }: ExperimentalThreadTabProps) {
  const environmentId = environment?.id ?? ''
  const enabled = !!threadId && !!environmentId
  const input = useMemo(() => ({ threadId, environmentId }), [threadId, environmentId])
  const { data, error, refetch, isFetching } = experimental_useRpcQuery({
    contract: queries, method: 'activation', input, enabled,
  })

  const ready = useVerified(input, refetch, enabled)
  const status = !enabled || error ? 'unavailable' : ready ? data : undefined
  return { status, input, refetch, fetching: isFetching }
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
      open(file) {
        setDeclined(!openDocument(panel, { ...input, scopeId, path: file.path }))
      },
    }),
  )
}

function heading(refresh: () => Promise<void>, busy: boolean) {
  return createElement('div', { className: 'flex items-center gap-1' },
    createElement('h2', { className: 'font-medium' }, text.settings.views.all),
    refreshButton(refresh, busy))
}

function Inventory({ input, probe }: { input: Scope, probe: () => Promise<void> }) {
  const visible = experimental_useTabVisible()
  const { data, error, refetch, isFetching } = experimental_useRpcQuery({
    contract: queries, method: 'catalog', input, enabled: visible,
  })
  const ready = useVerified(input, refetch, visible)
  const title = heading(async () => { await Promise.all([probe(), refetch()]) }, isFetching)
  if (!ready) return createElement(Fragment, null, title, notice(text.catalog.loading))
  if (error || !data || data === 'unavailable') {
    return createElement(Fragment, null, title, notice(labels.unavailable))
  }
  return createElement(Fragment, null, title,
    data.partial && notice(text.catalog.partial),
    !data.partial && !data.documents.length && notice(text.catalog.empty),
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
      const { status } = useActivation(props)
      return status === 'empty' || status === 'detected'
    },
    component: function OpenSpecPanel(props: ExperimentalThreadTabProps) {
      const { status, input, refetch, fetching } = useActivation(props)
      if (status !== 'empty' && status !== 'detected') {
        return createElement(Fragment, null, notice(labels[status ?? 'loading']),
          status && refreshButton(refetch, fetching))
      }
      return createElement('section', { className: 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-y-1 text-sm' },
        status === 'empty' ? createElement(Fragment, null, heading(refetch, fetching), notice(text.catalog.empty)) :
          createElement(Inventory, { key: JSON.stringify(input), input, probe: refetch }),
      )
    },
  })
  app.slots.experimental_tab({
    ...documentTab,
    title: text.viewer.launcher,
    layout: 'flush',
    icon: 'FileText',
    useVisible(props: ExperimentalThreadTabProps) {
      const { status } = useActivation(props)
      return status === 'detected' || status === 'empty'
    },
    run({ panel }) {
      panel.openTab({ tab: catalogTab })
    },
    component: DocumentTab,
    onClose: closeDocument,
  })
})
