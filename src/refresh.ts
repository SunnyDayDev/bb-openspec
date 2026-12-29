import { useEffect, useState } from 'react'
import { iconButton } from './controls.ts'
import { messages } from './messages.ts'

const label = messages().refresh

export function refreshButton(refresh: () => Promise<void>, busy: boolean) {
  return iconButton(label, 'ArrowReloadHorizontal', () => void refresh(), busy)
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
