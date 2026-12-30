import { experimental_VoiceInputTextarea as VoiceInput } from '@get-bb/plugin-sdk/app'
import { useEmphasis } from './review-preview.ts'
import { Popup } from './review-popup.ts'
import { action, field, focus, iconButton } from './controls.ts'
import type { SubmissionMemory } from './submission.ts'
import { passages } from './reconcile.ts'
import type { Run } from './document-find.ts'
import { reviewMarks, reveal } from './document-find.ts'
import type { sourceMap } from './selection.ts'
import { annotate, withComment, type Annotation, type Passage, type ReviewScope } from './annotation.ts'
import { createElement as h, useEffect, useLayoutEffect, useMemo, useState, type RefObject } from 'react'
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
  return h('div', { className: 'flex min-w-0 flex-wrap items-center gap-1' },
    h('button', { type: 'button', className: action, onMouseDown: event => event.preventDefault(), onClick: write }, labels.copy),
    notice && h('span', { role: 'status' }, notice))
}

export type ReviewMemory = SubmissionMemory & {
  notes?: Annotation[]
  index?: number
  draft?: { note: Annotation, text: string, chat?: boolean }
}

export type Review = {
  fileId?: string
  memory?: ReviewMemory
  pending?: Annotation[]
  recovering?: Annotation[]
  submitting?: boolean
  dismiss?: (id: string) => void
  retry?: () => void
  reconcile?: (changes: { original: Annotation, next: Annotation }[]) => boolean
  update?: (original: Annotation, next?: Annotation) => boolean
  scope: ReviewScope
  copy: Copy
  insert?: (annotation: Annotation) => Promise<boolean>
}

export function book({ className }: { className?: string } = {}) {
  return h('svg', {
    className: className ?? 'shrink-0', width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.8, strokeLinejoin: 'round', 'aria-hidden': true,
  }, h('path', { d: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M5 11l2 2 3-4' }))
}

const primary = focus + ' inline-flex min-h-6 min-w-0 items-center gap-1 rounded bg-primary px-2 py-1 text-primary-foreground hover:opacity-90 disabled:opacity-50'

export function useReview(article: RefObject<HTMLElement | null>, map: ReturnType<typeof sourceMap>,
  runs: Run[], review?: Review, selection?: Passage, stale?: boolean) {
  const locations = useMemo(() => passages(map, runs), [map, runs])
  const project = (note: Annotation) => locations.project(note, review?.scope.path ?? note.path)
  const memory = review?.memory
  const [local, setLocal] = useState<Annotation[]>(memory?.notes ?? [])
  const [position, setIndex] = useState(memory?.index ?? 0)
  const [draft, setDraft] = useState(memory?.draft)
  const notes = useMemo(() => local.concat(review?.pending ?? [], review?.recovering ?? []).map(project),
    [local, review?.pending, review?.recovering, locations, review?.scope.path])
  const outdated = notes.filter(note => note.outdated).length
  const index = Math.min(position, Math.max(0, notes.length - 1))
  const editing = useMemo(() => draft && project(draft.note), [draft?.note, locations, review?.scope.path])
  useLayoutEffect(() => {
    if (memory) Object.assign(memory, { notes: local, index, draft })
  }, [memory, local, index, draft])

  const [conflict, setConflict] = useState(false)
  useEffect(() => {
    if (stale || review?.submitting || !review?.reconcile) return
    const changes = (review.pending ?? []).map(original => ({ original, next: project(original) }))
      .filter(({ original, next }) => original.outdated !== next.outdated || original.movedTo !== next.movedTo ||
        JSON.stringify(original.current) !== JSON.stringify(next.current))
    if (!changes.length) return
    try {
      setConflict(!review.reconcile(changes))
    } catch {
      setConflict(true)
    }
  }, [locations, review?.pending, review?.submitting, stale])
  const current = notes[index]
  const recovering = index >= local.length + (review?.pending?.length ?? 0)
  const inChat = index >= local.length && !recovering
  const locked = index >= local.length && review?.submitting
  const emphasis = useEmphasis()
  const marks = useMemo(() => {
    const active = editing ?? notes.find(n => n.id === emphasis) ?? current
    const marked = editing && !draft?.chat && editing.id !== current?.id ? [...notes, editing] : notes
    return reviewMarks(marked.flatMap(note => {
      if (note.outdated) return []
      const ranges = note.visible ?? [{ start: map.normalized((note.current ?? note).start), end: map.normalized((note.current ?? note).end) }]
      if (!ranges.every(({ start, end }) => start >= 0 && start < end && end <= map.text.length)) return []
      return ranges.map(range => ({ ...range, selected: note.id === active.id }))
    }))
  }, [notes, current, editing, draft?.chat, map, emphasis])
  const earlier = !!(editing ?? current)?.outdated
  const canStart = review && !editing && !stale && selection?.quote.trim()

  function begin() {
    if (!review || !selection || !canStart) return
    const note = annotate(review.scope, selection)
    if (!note) return
    setDraft({ note: locations.identify(review.fileId ? { ...note, fileId: review.fileId } : note), text: '' })
    article.current?.ownerDocument.getSelection()?.removeAllRanges()
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (!canStart || event.key !== 'Enter' || !event.altKey || event.shiftKey || event.ctrlKey ||
        event.metaKey || event.nativeEvent.isComposing || event.defaultPrevented) return
    event.preventDefault()
    event.stopPropagation()
    begin()
  }

  function move(delta: number) {
    const next = (index + delta + notes.length) % notes.length
    setIndex(next)
    const note = notes[next]
    if (note.outdated) return
    const span = article.current?.querySelector<HTMLElement>('[data-from="' + map.normalized((note.current ?? note).start) + '"]')
    if (span) reveal(span, false)
  }

  function remove() {
    if (recovering) {
      review?.dismiss?.(current.id)
    } else if (inChat) {
      try {
        if (!review?.update?.(current)) return setConflict(true)
      } catch {
        return setConflict(true)
      }
    } else {
      setLocal(local.filter(note => note.id !== current.id))
    }
    setConflict(false)
    setIndex(Math.max(0, index - 1))
    article.current?.focus({ preventScroll: true })
  }

  function keep(note: Annotation) {
    if (current?.id === note.id) {
      setLocal(local.map(item => item.id === current.id ? note : item))
    } else {
      setIndex(local.length)
      setLocal([...local, note])
    }
  }

  async function saveToChat(note: Annotation) {
    if (draft?.chat) return !!review?.update?.(editing!, note)
    if (!await review?.insert?.(note)) return false
    review?.dismiss?.(note.id)
    setLocal(items => items.filter(item => item.id !== note.id))
    return true
  }

  function finish() {
    setDraft(undefined)
    article.current?.focus({ preventScroll: true })
  }

  const target = editing?.current ?? editing ?? selection ?? current?.current ?? current
  const controls = (target || review?.retry) && h('div', {
    role: 'group', 'aria-label': labels.provider,
    className: 'flex max-h-[50%] min-w-0 flex-wrap items-center gap-1.5 overflow-auto border-t border-border pt-1.5 text-xs [overflow-wrap:anywhere]',
  },
  review?.retry && h('div', { role: 'alert' },
    h('span', null, labels.attachFailed),
    h('button', { type: 'button', className: action, onClick: review.retry }, labels.retry)),
  target && h('span', { role: 'status', className: 'me-auto select-none tabular-nums text-muted-foreground' },
    viewer.location(target.start, target.end)),
  earlier && h('span', { role: 'status' }, labels.earlier),
  !earlier && outdated > 0 && h('span', { role: 'status' }, labels.outdated(outdated)),
  canStart && selection && h(Popup, { above: true, anchor: () => {
    const selection = article.current?.ownerDocument.getSelection()
    if (selection?.rangeCount) return selection.getRangeAt(0).getClientRects?.()[0]
  } }, h('button', {
    type: 'button', className: action + ' bg-muted font-medium', 'aria-keyshortcuts': 'Alt+Enter', title: labels.shortcut,
    onMouseDown: event => event.preventDefault(), onClick: begin,
  }, book(), labels.add),
  h(CopyQuote, {
    key: selection.start.offset + '-' + selection.end.offset, quote: selection.quote, copy: review.copy,
  })),
  conflict && h('span', { role: 'alert' }, labels.conflict),
  draft && h(Popup, { anchor: () => {
    const marked = article.current?.querySelectorAll<HTMLElement>('[data-review="active"]')
    const rects = marked?.[marked.length - 1]?.getClientRects()
    return rects?.[rects.length - 1] ?? article.current?.getBoundingClientRect()
  } }, h(Editor, {
    draft: { ...draft, note: editing! }, insert: draft.chat || review?.insert ? saveToChat : undefined, blocked: !!stale,
    change: text => setDraft({ ...draft, text }), keep, finish,
  })),
  !editing && current && h('div', { className: 'flex w-full flex-wrap items-center gap-1' },
    h('span', { role: 'status' }, labels.unsent(notes.length)),
    notes.length > 1 && iconButton(labels.previous, 'ChevronLeft', () => move(-1)),
    notes.length > 1 && iconButton(labels.next, 'ChevronRight', () => move(1)),
    h('div', { className: 'min-w-0 grow basis-28 border-s-2 border-border ps-2' },
      h('blockquote', { className: 'truncate text-muted-foreground', title: current.quote }, current.quote),
      current.comment && h('div', { className: 'truncate', title: current.comment }, current.comment)),
    locked && h('span', { role: 'status' }, labels.submitting),
    recovering && !locked && h('span', { role: 'status' }, labels.unconfirmed),
    !locked && h('button', { type: 'button', className: action, onClick: () => setDraft({ note: current, chat: inChat, text: current.comment ?? '' }) }, recovering ? labels.restore : labels.edit),
    !locked && h('button', { type: 'button', className: action, onClick: remove }, labels.remove)))
  return { controls, onKeyDown, marks }
}

interface EditorProps {
  remove?: () => void
  Voice?: typeof VoiceInput
  draft: NonNullable<ReviewMemory['draft']>
  insert: Review['insert']
  blocked: boolean
  change: (text: string) => void
  keep: (note: Annotation) => void
  finish: () => void
}

export function Editor({ remove, draft, insert, blocked, change, keep, finish, Voice = VoiceInput }: EditorProps) {
  const [recording, setRecording] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function confirm() {
    if (busy || recording) return
    const note = withComment(draft.note, draft.text)
    if (insert) {
      if (blocked) return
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
      keep(note)
    }
    finish()
  }

  return h('div', {
    className: 'flex min-w-0 flex-col gap-2 p-1', style: { width: 'min(28rem, calc(100vw - 28px))' },
    onKeyDown: event => {
      if (event.key !== 'Escape' || event.nativeEvent.isComposing || event.defaultPrevented) return
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      event.stopPropagation()
      if (!busy) finish()
    },
  },
    h('blockquote', { className: 'truncate border-s-2 border-border ps-2', title: draft.note.quote }, draft.note.quote),
    h(Voice, {
      onVoiceInputActiveChange: setRecording, onValueChange: change,
      rows: 3, readOnly: busy, autoFocus: true, 'aria-label': labels.comment, placeholder: labels.comment,
      className: field + ' block w-full resize-y py-2 ps-2 pe-9 text-sm', value: draft.text,
      onKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key !== 'Enter' || event.defaultPrevented || event.nativeEvent.isComposing ||
            event.shiftKey || event.ctrlKey || event.altKey || event.metaKey ||
            window.matchMedia?.('(pointer: coarse)').matches) return
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) void confirm()
      },
    }),
    !insert && h('span', { className: 'text-muted-foreground' }, labels.local),
    insert && h('span', { className: 'text-muted-foreground' }, labels.inline),
    failed && h('span', { role: 'alert' }, draft.chat ? labels.conflict : labels.failed),
    h('div', { className: 'flex flex-wrap justify-end gap-1' },
    remove && h('button', { type: 'button', disabled: busy || recording, className: action + ' me-auto', onClick: remove }, labels.remove),
    h('button', { type: 'button', className: action, disabled: busy, onClick: finish }, labels.cancel),
    h('button', {
      type: 'button', className: primary, disabled: busy || recording || (!!insert && blocked), onClick: confirm,
    }, insert && book(), draft.chat ? labels.update : !insert ? labels.keep : draft.note.outdated ? labels.insertOutdated : labels.insert)))
}
