import { FileOpener, usePreviewCleanup } from './file-opener.ts'
import { ReviewComposer } from './review-composer.ts'
import { action } from './controls.ts'
import { book } from './review.ts'
import { reviewIcon } from './draft-review.ts'
import { refreshButton, useVerified } from './refresh.ts'
import { closeDocument, DocumentTab, documentTab, openDocument } from './document-tab.ts'
import { createElement, Fragment, useMemo, useRef, useState } from 'react'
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
  settingsUnavailable?: boolean
  refresh: () => Promise<void>
  busy: boolean
}

function CatalogBrowser({ input, scopeId, documents, navigation, storageError, settingsUnavailable, refresh, busy }: BrowserProps) {
  const rpc = useRpc<typeof queries>()
  const panel = experimental_useAppPanel()
  const [declined, setDeclined] = useState(false)
  const [choices, setChoices] = useState(navigation)
  const [warning, setWarning] = useState(storageError)
  const latest = useRef(0)
  const scope = useMemo(() => ({ ...input, scopeId }), [input, scopeId])
  const session = experimental_useRpcQuery({ contract: queries, method: 'session', input: scope })
  const ready = useVerified(scope, session.refetch)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  async function mutate(save: () => Promise<'saved' | 'unavailable'>) {
    setPending(true)
    setFailed(false)
    try {
      const result = await save()
      setFailed(result !== 'saved')
      await session.refetch()
    } catch {
      setFailed(true)
    } finally {
      setPending(false)
    }
  }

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

  const membership = ready && !session.error && session.data !== 'unavailable' ? session.data : undefined
  const unavailable = ready && !membership
  const view = unavailable ? 'all' : choices.view
  const reload = async () => { await Promise.all([refresh(), session.refetch()]) }

  return createElement(Fragment, null,
    createElement('div', { className: 'row-start-1 flex min-w-0 flex-wrap items-center gap-1 text-xs' },
      createElement('div', { className: 'flex min-w-0 flex-wrap gap-0.5 rounded-md bg-muted p-0.5' },
        ...(['current', 'all'] as const).map(value => createElement('button', {
          key: value, type: 'button', 'aria-pressed': value === view, disabled: value === 'current' && unavailable,
          className: action + ' underline-offset-4 aria-pressed:bg-card aria-pressed:font-medium aria-pressed:underline',
          onClick: () => { if (view !== value) void update({ ...choices, view: value }) },
        }, text.settings.views[value]))),
      refreshButton(reload, busy || session.isFetching),
      view === 'current' && !!membership?.members.length && createElement('button', {
        type: 'button', disabled: pending,
        className: action,
        onClick: () => void mutate(() => rpc.call('clearSession', scope)),
      }, text.catalog.clearSession)),
    unavailable && createElement('div', { className: 'col-span-full flex flex-wrap items-center gap-1 text-xs' },
      notice(text.catalog.sessionUnavailable),
      createElement('button', {
        type: 'button', className: action + ' underline',
        onClick: () => void session.refetch(), disabled: session.isFetching,
      }, text.catalog.retrySession)),
    (settingsUnavailable || membership?.settingsUnavailable) && notice(text.catalog.settingsUnavailable),
    view === 'current' && membership && !membership.settingsUnavailable && notice(
      membership.trackingDisabled ? text.catalog.trackingDisabled :
      membership.historyUnavailable ? text.catalog.historyUnavailable : text.catalog.trackingPartial),
    failed && notice(text.catalog.updateFailed),
    declined && notice(text.viewer.declined),
    warning && notice(text.catalog.storageError),
    createElement(CatalogTree, {
      view,
      documents, choices, update, pending,
      toggle: (path, action) => void mutate(() => rpc.call('updateSession', { ...scope, path, action })),
      session: membership,
      open(file) {
        setDeclined(!openDocument(panel, { ...input, scopeId, path: file.path }))
      },
    }),
  )
}

function heading(refresh: () => Promise<void>, busy: boolean) {
  return createElement('div', { className: 'flex items-center gap-1' },
    createElement('h2', { className: 'font-medium' }, labels.title),
    refreshButton(refresh, busy))
}

function Inventory({ input, probe }: { input: Scope, probe: () => Promise<void> }) {
  const visible = experimental_useTabVisible()
  const { data, error, refetch, isFetching } = experimental_useRpcQuery({
    contract: queries, method: 'catalog', input, enabled: visible,
  })
  const ready = useVerified(input, refetch, visible)
  const refresh = async () => { await Promise.all([probe(), refetch()]) }
  const title = heading(refresh, isFetching)
  if (!ready) return createElement(Fragment, null, title, notice(text.catalog.loading))
  if (error || !data || data === 'unavailable') {
    return createElement(Fragment, null, title, notice(labels.unavailable))
  }
  return createElement(Fragment, null,
    !data.documents.length && title,
    data.sessionError && notice(text.catalog.updateFailed),
    data.partial && notice(text.catalog.partial),
    !data.partial && !data.documents.length && notice(text.catalog.empty),
    data.documents.length > 0 && createElement(CatalogBrowser, {
      key: data.scopeId, input, refresh, busy: isFetching, ...data,
    }),
  )
}

export default definePluginApp(app => {
  app.slots.fileOpener({
    id: 'review', title: 'OpenSpec', extensions: [],
    experimental_filenames: ['spec.md', 'proposal.md', 'design.md', 'tasks.md'],
    component: FileOpener,
  })
  app.experimental_icons.register({ name: reviewIcon, component: book })
  app.composer.customize({ id: 'reviews', scopes: ['thread'],
    banners: [{ id: 'review-pills', chrome: 'bare', component: ReviewComposer }] })
  app.slots.experimental_tab({
    ...catalogTab,
    icon: reviewIcon,
    title: labels.title,
    layout: 'padded',
    useVisible(props: ExperimentalThreadTabProps) {
      usePreviewCleanup(props.threadId)
      const { status } = useActivation(props)
      return status === 'empty' || status === 'detected'
    },
    component: function OpenSpecPanel(props: ExperimentalThreadTabProps) {
      const { status, input, refetch, fetching } = useActivation(props)
      if (status !== 'empty' && status !== 'detected') {
        return createElement(Fragment, null, notice(labels[status ?? 'loading']),
          status && refreshButton(refetch, fetching))
      }
      return createElement('section', { className: 'grid grid-cols-1 items-center gap-y-1.5 text-sm text-foreground [overflow-wrap:anywhere]' },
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
