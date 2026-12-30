import { createElement as h, useMemo } from 'react'
import { experimental_useRpcQuery, type PluginFileOpenerProps } from '@get-bb/plugin-sdk/app'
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

function Candidate({ path, source }: PluginFileOpenerProps) {
  const { threadId, environmentId, projectId, experimental_hostId: hostId } = source
  const input = useMemo(() => ({
    threadId: threadId!, environmentId: environmentId!, path,
    ...projectId !== null && { projectId }, ...hostId !== undefined && { hostId },
  }), [threadId, environmentId, path, projectId, hostId])
  const { data, error, refetch } = experimental_useRpcQuery({ contract: queries, method: 'resolveFile', input })
  const ready = useVerified(input, refetch)
  if (error || (ready && data === 'unavailable')) return status(labels.unavailable)
  return status(labels.loading)
}
