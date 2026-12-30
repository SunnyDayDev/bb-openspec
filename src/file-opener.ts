import { createElement as h, useEffect, useMemo, useRef } from 'react'
import { openDocument } from './document-tab.ts'
import {
  experimental_useRpcQuery, experimental_useAppPanel, experimental_usePluginId,
  type PluginFileOpenerProps, type ExperimentalPanelTabs,
} from '@get-bb/plugin-sdk/app'
import { classify, validRelativePath } from './catalog.ts'
import { queries } from './activation.ts'
import { messages } from './messages.ts'
import { useVerified } from './refresh.ts'

const labels = messages().viewer

function status(message: string) {
  return h('div', { role: 'status' }, message)
}

export function FileOpener(props: PluginFileOpenerProps) {
  const { path, source, Original } = props
  if (source.kind !== 'workspace' || !source.threadId || !source.environmentId) return h(Original)
  if (!validRelativePath(path)) return status(labels.unavailable)
  if (!classify(path)) return h(Original)
  return h(Candidate, props)
}

function previewKey(panel: ExperimentalPanelTabs, pluginId: string, props: PluginFileOpenerProps) {
  const selected = panel.tabs.find(tab => tab.key === panel.selectedKey)
  if (!panel.open || !selected?.closable) return
  const { detail } = selected
  if (detail.kind !== 'plugin' || detail.pluginId !== pluginId || detail.tab.id !== 'file-opener:review') return
  const params = detail.params
  if (!params || typeof params !== 'object' || !('path' in params) || params.path !== props.path || !('source' in params)) return
  const source = params.source
  if (!source || typeof source !== 'object' || Array.isArray(source)) return
  if (source.kind === 'workspace' && source.threadId === props.source.threadId &&
      source.environmentId === props.source.environmentId && source.projectId === props.source.projectId &&
      source.experimental_hostId === props.source.experimental_hostId) return selected.key
}

function Candidate(props: PluginFileOpenerProps) {
  const { path, source } = props
  const panel = experimental_useAppPanel()
  const pluginId = experimental_usePluginId()
  const handled = useRef(false)
  const { threadId, environmentId, projectId, experimental_hostId: hostId } = source
  const input = useMemo(() => ({
    threadId: threadId!, environmentId: environmentId!, path,
    ...projectId !== null && { projectId }, ...hostId !== undefined && { hostId },
  }), [threadId, environmentId, path, projectId, hostId])
  const { data, error, refetch } = experimental_useRpcQuery({ contract: queries, method: 'resolveFile', input })
  const ready = useVerified(input, refetch)
  useEffect(() => {
    if (!ready || error || !data || data === 'unavailable' || handled.current) return
    const key = previewKey(panel.getTabs(), pluginId, props)
    if (!key) return
    handled.current = true
    if (openDocument(panel, { ...input, scopeId: data })) panel.closeTab(key)
  }, [ready, error, data, panel, pluginId, props, input])
  if (error || (ready && data === 'unavailable')) return status(labels.unavailable)
  return status(labels.loading)
}
