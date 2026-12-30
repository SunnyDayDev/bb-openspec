import { action } from './controls.ts'
import { messages } from './messages.ts'
import { createElement as h, useEffect, useRef, useState, type HTMLAttributes } from 'react'
import type { Annotation } from './annotation.ts'
import { Popup } from './review-popup.ts'
import { Preview } from './review-preview.ts'

const labels = messages().review

function segment(target: EventTarget) {
  return (target as HTMLElement).closest<HTMLElement>('[data-review-ids]') ?? undefined
}

function anchor(element: HTMLElement, y?: number) {
  const index = Array.from(element.getClientRects()).findIndex(line => y !== undefined && line.top <= y && y <= line.bottom)
  return () => {
    if (!element.isConnected) return
    const lines = element.getClientRects()
    return lines[index] ?? lines[0] ?? element.getBoundingClientRect()
  }
}

export function usePassageReview(notes: Annotation[], disabled: boolean,
  edit: (note: Annotation) => void) {
  const invoked = useRef<ReturnType<typeof anchor> | undefined>(undefined)
  const [choice, setChoice] = useState<HTMLElement>()
  function cancel() {
    setChoice(undefined)
    choice?.focus({ preventScroll: true })
    dismiss()
  }
  function choose(note: Annotation) {
    setChoice(undefined)
    dismiss()
    edit(note)
  }
  function activate(target: EventTarget, y?: number) {
    const element = segment(target)
    if (!element || disabled || element.closest('a,button,summary,input,textarea') ||
        element.ownerDocument.getSelection()?.isCollapsed === false) return
    const reviews = matching(element)
    invoked.current = anchor(element, y)
    if (reviews.length === 1) choose(reviews[0])
    else if (reviews.length) setChoice(element)
    return reviews.length > 0
  }
  const [hover, setHover] = useState<{ element: HTMLElement, y?: number }>()
  function inspect(target: EventTarget, y?: number) {
    const element = segment(target)
    setHover(element && !disabled ? { element, y } : undefined)
  }
  const dismiss = () => setHover(undefined)
  useEffect(() => {
    if (disabled) {
      setChoice(undefined)
      dismiss()
    }
  }, [disabled])
  const events: HTMLAttributes<HTMLElement> = {
    onPointerOver: e => inspect(e.target, e.clientY), onPointerOut: dismiss,
    onFocus: e => inspect(e.target), onBlur: dismiss,
    onClick: e => {
      if (!e.defaultPrevented && !activate(e.target, e.clientY)) setChoice(undefined)
    },
    onKeyDown: e => {
      if (e.key === 'Escape') dismiss()
      if (e.defaultPrevented || e.nativeEvent.isComposing || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return
      if ((e.key === 'Enter' || e.key === ' ') && activate(e.target)) e.preventDefault()
    },
  }
  function matching(element: HTMLElement) {
    const ids = element.dataset.reviewIds?.split(' ') ?? []
    return notes.filter(n => !n.outdated && ids.includes(n.id))
      .sort((a, b) => (a.current ?? a).start.offset - (b.current ?? b).start.offset)
  }
  const target = choice ?? hover?.element
  const covering = target ? matching(target) : []
  const popup = !disabled && target && covering.length > 0 && h(Popup, {
    anchor: choice ? invoked.current! : anchor(target, hover?.y),
  }, choice ? h('div', {
    role: 'group', 'aria-label': labels.choose, className: 'flex max-w-sm flex-col gap-1 p-1',
    onKeyDown: event => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        cancel()
      }
    },
  }, h('strong', { className: 'px-1.5' }, labels.choose),
  covering.map((note, i) => h('button', {
    key: note.id, type: 'button', autoFocus: !i, className: action + ' text-start',
    onClick: () => choose(note),
  }, i + 1 + '.', h('span', { className: 'truncate' }, note.quote),
  note.comment && h('span', { className: 'truncate font-medium' }, note.comment))),
  h('button', { type: 'button', className: action, onClick: cancel }, labels.cancel))
    : h(Preview, { notes: covering }))
  return { events, popup, invoked }
}
