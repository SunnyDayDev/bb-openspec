import { annotate, withComment, type Annotation, type Passage, type ReviewScope } from './annotation.ts'
import { createElement as h, useState, type RefObject } from 'react'
import { messages } from './messages.ts'

const { review: labels, viewer } = messages()
type Copy = (content: { text: string }) => Promise<boolean>

function CopyQuote({ quote, copy }: { quote: string, copy: Copy }) {
  const [notice, setNotice] = useState('')
  async function write() {
    setNotice('')
    try {
      setNotice(await copy({ text: quote }) ? labels.copied : labels.copyFailed)
    } catch {
      setNotice(labels.copyFailed)
    }
  }
  return h('div', { className: 'flex items-center gap-1' },
    h('button', { type: 'button', onMouseDown: event => event.preventDefault(), onClick: write }, labels.copy),
    notice && h('span', { role: 'status' }, notice))
}

export type Review = {
  scope: ReviewScope
  copy: Copy
  insert?: (annotation: Annotation) => Promise<boolean>
}

function book() {
  return h('svg', {
    width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.8, strokeLinejoin: 'round', 'aria-hidden': true,
  }, h('path', { d: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M5 11l2 2 3-4' }))
}

const action = 'inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-accent'
const primary = 'inline-flex items-center gap-1 rounded bg-primary px-2 py-1 text-primary-foreground'

export function useReview(article: RefObject<HTMLElement | null>, review?: Review, selection?: Passage, stale?: boolean) {
  const [notes, setNotes] = useState<Annotation[]>([])
  const [editing, setEditing] = useState<Annotation>()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const insert = review?.insert
  const canStart = review && !editing && !stale && selection?.quote.trim()

  function begin() {
    if (!review || !selection || !canStart) return
    setEditing(annotate(review.scope, selection))
    article.current?.ownerDocument.getSelection()?.removeAllRanges()
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (!canStart || event.key !== 'Enter' || !event.altKey || event.shiftKey || event.ctrlKey ||
        event.metaKey || event.nativeEvent.isComposing || event.defaultPrevented) return
    event.preventDefault()
    event.stopPropagation()
    begin()
  }

  async function confirm() {
    if (!editing || busy) return
    const note = withComment(editing, editing.comment ?? '')
    if (insert) {
      if (stale) return
      setBusy(true)
      setFailed(false)
      try {
        if (!await insert(note)) return setFailed(true)
      } catch {
        return setFailed(true)
      } finally {
        setBusy(false)
      }
    } else {
      setNotes([...notes, note])
    }
    setEditing(undefined)
    article.current?.focus({ preventScroll: true })
  }

  const target = editing ?? selection
  const controls = (target || notes.length > 0) && h('div', {
    className: 'flex max-h-[50%] flex-wrap items-center gap-2 overflow-auto border-t bg-background py-1 text-xs',
  },
  target && h('span', { role: 'status', className: 'select-none text-muted-foreground' },
    viewer.location(target.start, target.end)),
  canStart && h('button', {
    type: 'button', className: action, 'aria-keyshortcuts': 'Alt+Enter', title: labels.shortcut,
    onMouseDown: event => event.preventDefault(), onClick: begin,
  }, book(), labels.add),
  !editing && review && selection?.quote.trim() && h(CopyQuote, {
    key: selection.start.offset + '-' + selection.end.offset, quote: selection.quote, copy: review.copy,
  }),
  editing && h('div', { className: 'flex w-full min-w-0 flex-col gap-1' },
    h('blockquote', { className: 'truncate border-s-2 ps-2' }, editing.quote),
    h('textarea', {
      rows: 2, readOnly: busy, autoFocus: true, 'aria-label': labels.comment, placeholder: labels.comment,
      className: 'resize-y rounded border bg-background p-1 text-sm', value: editing.comment ?? '',
      onInput: (event: React.FormEvent<HTMLTextAreaElement>) => setEditing({ ...editing, comment: event.currentTarget.value }),
    }),
    !insert && h('span', { className: 'text-muted-foreground' }, labels.local),
    failed && h('span', { role: 'alert' }, labels.failed),
    h('div', null, h('button', {
      type: 'button', className: primary, disabled: busy || (!!insert && stale), onClick: confirm,
    }, insert ? labels.insert : labels.keep))),
  notes.length > 0 && h('span', null, labels.unsent(notes.length)))
  return { controls, onKeyDown }
}
