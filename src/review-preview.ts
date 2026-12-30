import { createElement as h, useSyncExternalStore } from 'react'
import { reviewLocation } from './review-line.ts'
import type { Snapshot } from './snapshot.ts'

let highlighted: string | undefined
const listeners = new Set<() => void>()

export function emphasize(id?: string) {
  highlighted = id
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useEmphasis() {
  return useSyncExternalStore(subscribe, () => highlighted)
}

export function Preview({ notes }: { notes: Snapshot[] }) {
  return h('div', { role: 'tooltip', className: 'max-w-sm text-sm [overflow-wrap:anywhere]' },
    notes.map(note => h('div', { key: note.id, className: 'space-y-1.5 p-2 whitespace-pre-wrap' },
      h('blockquote', { className: 'border-s-2 border-border ps-2 text-muted-foreground' }, note.quote),
      note.comment && h('div', null, note.comment),
      h('div', { className: 'text-xs text-muted-foreground' }, reviewLocation(note)))))
}
