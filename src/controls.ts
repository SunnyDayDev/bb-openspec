import { experimental_Icon as Icon } from '@get-bb/plugin-sdk/app'
import { createElement as h } from 'react'

export const focus = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current'
export const action = focus + ' inline-flex min-h-6 min-w-0 items-center gap-1 rounded px-1.5 hover:bg-accent hover:text-accent-foreground disabled:opacity-50'
export const field = focus + ' min-h-6 min-w-0 max-w-full rounded border border-border bg-card px-1.5 text-foreground'

export function iconButton(label: string, name: string, onClick: () => void, disabled = false) {
  return h('button', {
    type: 'button', title: label, 'aria-label': label, onClick, disabled,
    className: action + ' size-6 shrink-0 justify-center',
  }, h(Icon, { name, 'aria-hidden': true, className: 'size-3.5 shrink-0' }))
}
