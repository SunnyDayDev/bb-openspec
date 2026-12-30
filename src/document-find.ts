import { field, iconButton } from './controls.ts'
import { createContext, createElement as h, useContext, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { messages } from './messages.ts'

const labels = messages().viewer
export type Run = { from: number, value: string, block: number }
type Piece = { start: number, end: number, index: number }

function find(runs: Run[], query: string) {
  const pieces = new Map<number, Piece[]>()
  let count = 0
  if (query) {
    const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu')
    for (let i = 0; i < runs.length;) {
      const first = i
      let text = ''
      while (i < runs.length && runs[i].block === runs[first].block) text += runs[i++].value
      let cursor = first
      let offset = 0
      for (const match of text.matchAll(pattern)) {
        const last = match.index + match[0].length
        while (offset < last) {
          const { from, value } = runs[cursor]
          const next = offset + value.length
          if (next > match.index) {
            const list = pieces.get(from) ?? []
            list.push({ start: Math.max(0, match.index - offset), end: Math.min(last, next) - offset, index: count })
            pieces.set(from, list)
          }
          if (next > last) break
          offset = next
          cursor++
        }
        count++
      }
    }
  }
  return { pieces, count }
}

export const Highlights = createContext({ pieces: new Map<number, Piece[]>(), active: 0 })

type Boundary = { offset: number, ids: string, selected: boolean }
export const ReviewMarks = createContext<Boundary[]>([])

// Group coincident endpoints before emitting each half-open segment.
export function reviewMarks(ranges: { id: string, start: number, end: number, selected: boolean }[]) {
  const edges = ranges.flatMap(({ id, start, end, selected }) => [
    { offset: start, id, add: true, selected }, { offset: end, id, add: false, selected },
  ]).sort((a, b) => a.offset - b.offset || Number(a.add) - Number(b.add))
  const covering = new Set<string>()
  const boundaries: Boundary[] = []
  let selected = false
  for (const [i, edge] of edges.entries()) {
    if (edge.add) covering.add(edge.id)
    else covering.delete(edge.id)
    if (edge.selected) selected = edge.add
    if (edge.offset !== edges[i + 1]?.offset)
      boundaries.push({ offset: edge.offset, ids: [...covering].join(' '), selected })
  }
  return boundaries
}

export function PassageText({ from, value, keyword }: Run & { keyword: boolean }) {
  const { pieces, active } = useContext(Highlights)
  const edges = useContext(ReviewMarks)
  let low = 0
  let high = edges.length
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if (edges[mid].offset <= from) low = mid + 1
    else high = mid
  }
  function part(start: number, end: number, match?: number) {
    if (!edges.length) return fragment(start, end, match)
    const parts = []
    while (start < end) {
      while (low < edges.length && edges[low].offset <= from + start) low++
      const next = low < edges.length ? Math.min(end, edges[low].offset - from) : end
      parts.push(fragment(start, next, match, edges[low - 1]))
      start = next
    }
    return parts
  }
  function fragment(start: number, end: number, match?: number, edge?: Boundary) {
    if (start === end) return null
    const current = match === active
    const review = edge?.ids ? edge.selected ? 'active' : 'pending' : undefined
    const style = match !== undefined
      ? current ? 'bg-primary text-primary-foreground underline' : 'bg-muted text-foreground underline'
      : keyword || review ? 'bg-accent text-accent-foreground' : ''
    const border = review === 'active' ? ' border-b-2 border-[color:var(--timeline-accent)]'
      : review ? ' border-b-2 border-dotted border-current' : ''
    return h(keyword || match !== undefined ? 'mark' : 'span', {
      key: start, 'data-from': from + start, 'aria-current': current || undefined,
      'data-review': review, 'data-review-ids': edge?.ids || undefined, tabIndex: review ? 0 : undefined,
      className: (keyword ? 'rounded font-semibold ' : '') + style + border,
    }, value.slice(start, end))
  }
  const matches = pieces.get(from)
  if (!matches) return part(0, value.length)
  const result = []
  let offset = 0
  for (const { start, end, index } of matches) {
    result.push(part(offset, start), part(start, end, index))
    offset = end
  }
  result.push(part(offset, value.length))
  return result
}

export function expandParents(target: HTMLElement) {
  for (let section = target.closest('details'); section; section = section.parentElement?.closest('details') ?? null) {
    section.open = true
  }
}

export function reveal(target: HTMLElement, focus: boolean) {
  expandParents(target)
  if (focus) target.focus({ preventScroll: true })
  target.scrollIntoView?.({ block: 'center' })
}

export function useDocumentFind(runs: Run[], article: RefObject<HTMLElement | null>) {
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState<string>()
  const [active, setActive] = useState(0)
  const { pieces, count } = useMemo(() => find(runs, query ?? ''), [runs, query])
  const highlights = useMemo(() => ({ pieces, active }), [pieces, active])

  function revealCurrent() {
    const current = article.current?.querySelector<HTMLElement>('mark[aria-current]')
    if (current) reveal(current, false)
  }

  useLayoutEffect(revealCurrent, [article, highlights])

  function open() {
    setQuery(value => value ?? '')
    input.current?.focus()
    input.current?.select()
  }

  function move(delta: number) {
    if (count === 1) revealCurrent()
    else if (count) setActive((active + delta + count) % count)
    input.current?.focus()
  }

  function close() {
    setQuery(undefined)
    setActive(0)
    article.current?.focus({ preventScroll: true })
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.shiftKey || event.altKey) return
    if ((event.key.toLowerCase() === 'f' || event.code === 'KeyF') && event.metaKey !== event.ctrlKey) {
      event.preventDefault()
      event.stopPropagation()
      open()
    } else if (query !== undefined && event.key === 'Escape' && !event.ctrlKey && !event.metaKey) {
      event.preventDefault()
      event.stopPropagation()
      close()
    }
  }

  const controls = query === undefined
    ? iconButton(labels.find, 'Search', open)
    : h('div', { className: 'flex min-w-0 grow basis-64 flex-wrap items-center gap-1' },
      h('input', {
        type: 'search', ref: input, autoFocus: true, 'aria-label': labels.find, placeholder: labels.find,
        className: field + ' grow basis-24',
        value: query,
        onInput: (event: React.FormEvent<HTMLInputElement>) => {
          setQuery(event.currentTarget.value)
          setActive(0)
        },
        onKeyDown: event => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing && !event.ctrlKey && !event.metaKey && !event.altKey) {
            event.preventDefault()
            move(event.shiftKey ? -1 : 1)
          }
        },
      }),
      h('span', { role: 'status', className: 'tabular-nums text-muted-foreground' },
        query && (count ? labels.matches(active + 1, count) : labels.noMatches)),
      h('div', { className: 'ms-auto flex' },
        iconButton(labels.previous, 'ChevronUp', () => move(-1), !count),
        iconButton(labels.next, 'ChevronDown', () => move(1), !count),
        iconButton(labels.closeFind, 'X', close)))

  return { controls, onKeyDown, highlights }
}
