import { experimental_readPromptMentionClipboard as read, useComposer } from '@get-bb/plugin-sdk/app'
import { createElement as h, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { listenForPaste } from './review-paste.ts'
import { messages } from './messages.ts'
import { Popup } from './review-popup.ts'
import { emphasize, Preview } from './review-preview.ts'
import { decodeSnapshot, type Snapshot } from './snapshot.ts'
import { Editor } from './review.ts'
import { isLegacyMarker, reviewLabel, rewrite } from './draft-review.ts'

const labels = messages().review
type Target = { note: Snapshot, element: HTMLElement }

function useLegacyWarning(composer: ReturnType<typeof useComposer>) {
  const { key, draft } = composer
  const previous = useRef<{ key: string, lines: Map<string, string> }>({ key, lines: new Map() })
  const [warning, setWarning] = useState(false)
  useLayoutEffect(() => {
    const lines = new Map<string, string>()
    for (const m of draft.mentions) {
      if (m.kind !== 'plugin' || !isLegacyMarker(m)) continue
      const end = draft.text.indexOf('\n', m.to)
      const body = draft.text.slice(m.to, end < 0 ? undefined : end)
      if (body.trim()) lines.set(m.id, body)
    }
    const marked = new Map<string, number>()
    for (const body of lines.values()) marked.set(body, (marked.get(body) ?? 0) + 1)
    let remaining = false
    if (previous.current.key === key) {
      for (const [id, body] of previous.current.lines) {
        if (!lines.has(id) && draft.text.split(body).length - 1 > (marked.get(body) ?? 0)) {
          remaining = true
          lines.set(id, body)
        }
      }
    }
    previous.current = { key, lines }
    setWarning(remaining)
  }, [key, draft])
  return warning
}

export function ReviewComposer() {
  const composer = useComposer()
  const ref = useRef<HTMLDivElement>(null)
  const leftover = useLegacyWarning(composer)
  const [failed, setFailed] = useState(false)
  const [hover, setHover] = useState<Target>()
  const [editing, setEditing] = useState<Target & { text: string, key: string, environment: string | null, thread: string }>()
  const scope = composer.scope
  const draft = composer.draft
  function open(target: Target) {
    if (scope.kind !== 'thread' || composer.isSubmitting) return
    setFailed(false)
    setHover(undefined)
    setEditing({ ...target, text: target.note.comment ?? '', key: composer.key, environment: scope.environmentId, thread: scope.threadId })
  }
  function finish() {
    setEditing(undefined)
    composer.focus()
  }
  function update(next?: Snapshot) {
    const current = composer.scope
    if (!editing || !ref.current?.isConnected || current.kind !== 'thread' || composer.key !== editing.key ||
      current.threadId !== editing.thread || current.environmentId !== editing.environment || composer.isSubmitting) return false
    composer.replace(latest => rewrite(latest, editing.note, next))
    return true
  }
  function remove() {
    try {
      if (update()) return finish()
    } catch { /* The draft changed. */ }
    setFailed(true)
  }
  const pills = useMemo(() => {
    const found = new Map<string, Snapshot>()
    for (const m of draft.mentions) {
      if (m.kind !== 'plugin' || m.pluginId !== 'openspec' || m.provider !== 'review') continue
      const value = decodeSnapshot(m.id)
      if (value && reviewLabel(value) === m.label && draft.text.slice(m.from, m.to) === '@' + m.label) found.set(m.id, value)
    }
    return found
  }, [draft])

  useLayoutEffect(() => {
    const root = ref.current?.closest<HTMLElement>('[data-app-composer]')
    if (!root) return
    const dispose = listenForPaste(root, () => setFailed(true))
    function identify(event: Event) {
      const element = (event.target as HTMLElement).closest<HTMLElement>('[contenteditable=true] [data-prompt-mention]')
      const m = element && read(element)?.mention
      const note = m?.kind === 'plugin' && m.pluginId === 'openspec' && m.provider === 'review' && pills.get(m.id)
      return note && element ? { element, note } : undefined
    }
    function inspect(event: Event) {
      setHover(identify(event))
    }
    function click(event: MouseEvent) {
      const target = identify(event)
      if (!target || event.button !== 0 || editing) return
      event.preventDefault()
      open(target)
    }
    const leave = () => setHover(undefined)
    root.addEventListener('click', click)
    root.addEventListener('pointerover', inspect)
    root.addEventListener('pointerleave', leave)
    return () => {
      dispose()
      root.removeEventListener('click', click)
      root.removeEventListener('pointerover', inspect)
      root.removeEventListener('pointerleave', leave)
    }
  }, [composer, composer.key, composer.layout, pills, !!editing])
  useLayoutEffect(() => {
    const active = editing ?? hover
    if (!active) return
    emphasize(active.note.id)
    return () => emphasize()
  }, [hover, editing])
  useLayoutEffect(() => { setHover(undefined) }, [draft])
  const same = editing && scope.kind === 'thread' && composer.key === editing.key &&
    scope.threadId === editing.thread && scope.environmentId === editing.environment
  return h('div', { ref, 'data-review-composer': '' },
    leftover && h('span', { role: 'status', className: 'text-xs text-muted-foreground' }, labels.leftover),
    Array.from(pills.values(), (note, i) => h('button', {
      key: note.id, type: 'button', className: 'sr-only focus:not-sr-only',
      onClick: event => open({ note, element: event.currentTarget }),
      onFocus: event => setHover({ note, element: event.currentTarget }), onBlur: () => setHover(undefined),
    }, labels.edit + ' ' + (i + 1) + ' · ' + reviewLabel(note))),
    same && editing && h(Popup, { anchor: () => editing.element.isConnected
      ? editing.element.getBoundingClientRect() : ref.current?.getBoundingClientRect() },
      h(Editor, {
        draft: { note: { ...editing.note, threadId: editing.thread, environmentId: editing.environment ?? '' },
          text: editing.text, chat: true },
        change: text => setEditing({ ...editing, text }), insert: async note => update(note),
        keep: () => {}, finish, remove, blocked: composer.isSubmitting,
      })),
    !editing && hover && hover.element.isConnected && h(Popup, { above: true, anchor: () => hover.element.getBoundingClientRect() },
      h(Preview, { notes: [hover.note] })),
    failed && h('button', { type: 'button', role: 'alert', onClick: () => setFailed(false) }, editing ? labels.conflict : labels.invalidMarker))
}
