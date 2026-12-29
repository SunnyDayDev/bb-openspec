import { createElement as h } from 'react'
import { experimental_Icon as Icon } from '@get-bb/plugin-sdk/app'
import { messages } from './messages.ts'

const label = messages().refresh

export function refreshButton(refresh: () => Promise<void>, busy: boolean) {
  return h('button', {
    type: 'button', title: label, 'aria-label': label, disabled: busy,
    onClick: () => void refresh(),
    className: 'inline-flex size-6 shrink-0 items-center justify-center rounded hover:bg-accent focus-visible:outline disabled:opacity-50',
  }, h(Icon, { name: 'RefreshCw', 'aria-hidden': true, className: 'size-3.5' }))
}
