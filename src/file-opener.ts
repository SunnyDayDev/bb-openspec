import { createElement as h } from 'react'
import type { PluginFileOpenerProps } from '@get-bb/plugin-sdk/app'
import { validRelativePath } from './catalog.ts'
import { messages } from './messages.ts'

const labels = messages().viewer

export function FileOpener({ path, source, Original }: PluginFileOpenerProps) {
  if (source.kind === 'workspace' && !validRelativePath(path)) {
    return h('div', { role: 'status' }, labels.unavailable)
  }
  return h(Original)
}
