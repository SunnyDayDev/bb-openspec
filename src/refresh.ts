import { createElement as h, useEffect, useState } from 'react'
import { experimental_Icon as Icon } from '@get-bb/plugin-sdk/app'
import { messages } from './messages.ts'

const label = messages().refresh

export function refreshButton(refresh: () => Promise<void>, busy: boolean) {
  return h('button', {
    type: 'button', title: label, 'aria-label': label, disabled: busy,
    onClick: () => void refresh(),
    className: 'inline-flex size-6 shrink-0 items-center justify-center rounded hover:bg-accent focus-visible:outline disabled:opacity-50',
  }, h(Icon, { name: 'ArrowReloadHorizontal', 'aria-hidden': true, className: 'size-3.5' }))
}

export function useVerified(input: object, refetch: () => Promise<void>, enabled = true) {
  // Even a fresh BB cache entry can predate a worktree switch.
  const [verified, setVerified] = useState<typeof input>()
  useEffect(() => {
    if (!enabled) {
      setVerified(undefined)
      return
    }
    let current = true
    void refetch().then(() => {
      if (current) setVerified(input)
    })
    return () => { current = false }
    // Only reverify on entry. A new refetch function may itself result from a read.
  }, [input, enabled])

  return enabled && verified === input
}
