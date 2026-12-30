import { field, focus, iconButton } from './controls.ts'
import { useReview, type Review } from './review.ts'
import { createContext, createElement as h, useContext, useEffect, useLayoutEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { Highlights, ReviewMarks, PassageText, expandParents, reveal, useDocumentFind, type Run } from './document-find.ts'
import { useReadingPosition, type Bookmark } from './reading-position.ts'
import { destination, headingIndex } from './document-link.ts'
import { locateSelection, sourceMap } from './selection.ts'
import { messages } from './messages.ts'
import { isTask, markdown, taskProgress, type TaskCounts } from './task-progress.ts'
import type { SyntaxNode } from '@lezer/common'

const { viewer: labels, progress } = messages()
const keywords = /(?<![\p{L}\p{M}\p{N}\p{Pc}])(?:SHALL|MUST|GIVEN|WHEN|THEN|AND)(?![\p{L}\p{M}\p{N}\p{Pc}])/gu
const deltaAccents = new Map([
  ['ADDED Requirements', 'border-[color:var(--diff-added)]'],
  ['MODIFIED Requirements', 'border-[color:var(--warning)]'],
  ['REMOVED Requirements', 'border-[color:var(--diff-removed)]'],
  ['RENAMED Requirements', 'border-[color:var(--timeline-accent)]'],
])

function meter(value: TaskCounts, label: string, key: string) {
  const summary = progress.summary(value)
  return h('div', {
    key, role: 'meter', 'aria-label': label, 'aria-valuetext': summary,
    'aria-valuemin': 0, 'aria-valuemax': value.total, 'aria-valuenow': value.done,
    className: 'select-none text-xs tabular-nums text-muted-foreground',
  }, summary)
}

const Follow = createContext<(url: string) => void>(() => {})

function Reference({ url, children }: { url: string, children?: ReactNode }) {
  const follow = useContext(Follow)
  return h('button', {
    type: 'button', role: 'link', className: focus + ' inline cursor-pointer select-text text-start underline',
    onClick: event => {
      event.preventDefault()
      follow(url)
    },
  }, children)
}

function render(source: string, prefix: string, tasks: boolean) {
  const outline: { id: string, label: string, level: number }[] = []
  const runs: Run[] = []
  let block = 0
  function text(from: number, to: number, keyword = false) {
    if (from >= to) return null
    const value = source.slice(from, to)
    const run = { from, value, block }
    runs.push(run)
    return h(PassageText, { ...run, keyword, key: from })
  }

  // Lezer leaves ordinary inline text in gaps between syntax nodes.
  function inline(node: SyntaxNode, from = node.from, to = node.to) {
    if (/Heading|^(Paragraph|TableCell|Task)$/.test(node.name)) block++
    const result: ReactNode[] = []
    let offset = from
    function prose(end: number) {
      if (offset >= end) return
      if (node.name === 'InlineCode') {
        result.push(text(offset, end))
        return
      }
      const start = offset
      for (const match of source.slice(start, end).matchAll(keywords)) {
        const index = start + match.index
        result.push(text(offset, index), text(index, index + match[0].length, true))
        offset = index + match[0].length
      }
      result.push(text(offset, end))
    }

    for (let child = node.firstChild; child && child.from < to; child = child.nextSibling) {
      if (child.to <= from) continue
      if (child.name === 'TaskMarker' && !isTask(node)) continue
      prose(child.from)
      result.push(element(child))
      offset = child.to
    }
    prose(to)
    return result
  }

  function blocks(node: SyntaxNode) {
    const result: ReactNode[] = []
    for (let child = node.firstChild; child; child = child.nextSibling) result.push(element(child))
    return result
  }

  function tableRow(node: SyntaxNode) {
    // Lezer omits empty cells but retains adjacent delimiter nodes.
    const cells: ReactNode[] = []
    const tag = node.name === 'TableHeader' ? 'th' : 'td'
    for (let child = node.firstChild; child; child = child.nextSibling) {
      const empty = child.name === 'TableDelimiter' && child.prevSibling?.name === 'TableDelimiter'
      if (empty || child.name === 'TableCell') {
        cells.push(h(tag, {
          key: child.from, className: 'border border-border px-2 py-1 text-start',
        }, empty ? null : inline(child)))
      }
    }
    return h('tr', { key: node.from }, cells)
  }

  function heading(node: SyntaxNode) {
    if (!/^(ATX|Setext)Heading[1-6]$/.test(node.name)) return
    const level = Number(node.name.at(-1))
    const start = node.name.startsWith('ATX') ? node.firstChild!.to : node.from
    const end = node.lastChild?.name === 'HeaderMark' && node.lastChild.from >= start ? node.lastChild.from : node.to
    const raw = source.slice(start, end)
    const label = raw.trim()
    const accent = level === 2 && node.parent?.name === 'Document' && deltaAccents.get(label)
    const size = level === 1 ? 'text-lg' : level === 2 ? 'text-base' : 'text-sm'
    const id = prefix + '-' + node.from
    const title = h('h' + level, {
      id, key: node.from, tabIndex: -1,
      className: focus + ' inline font-semibold ' + size + (accent ? ' border-s-4 ps-2 ' + accent : ''),
    }, inline(node, end - raw.trimStart().length, start + raw.trimEnd().length))
    return { level, id, title, label }
  }

  function documentBlocks(root: SyntaxNode, totals: ReturnType<typeof taskProgress>) {
    const result: ReactNode[] = []
    if (totals) result.push(meter(totals.overall, progress.overall, 'overall'))
    const groups: { level: number, id: string, grouped: boolean, children: ReactNode[] }[] = []
    const target = () => groups.at(-1)?.children ?? result

    function closeGroups(level: number) {
      while (groups.length && groups.at(-1)!.level >= level) {
        const group = groups.pop()!
        const className = !group.grouped ? 'my-2' : group.level === 3
          ? 'my-2 rounded-md border border-border px-2 py-1'
          : 'my-2 border-s-2 border-border ps-2'
        target().push(h('details', {
          key: group.id, open: true, className,
          'aria-labelledby': group.grouped ? group.id : undefined,
        }, group.children))
      }
    }

    for (let node = root.firstChild; node; node = node.nextSibling) {
      const firstRun = runs.length
      const current = heading(node)
      if (!current) {
        target().push(element(node))
        continue
      }
      const { level, label, title, id } = current
      closeGroups(level)
      const requirement = level === 3 && /^Requirement:\s+\S/.test(label)
      const scenario = level === 4 && groups.at(-1)?.grouped && /^Scenario:\s+\S/.test(label)
      outline.push({ level, id, label: runs.slice(firstRun).map(run => run.value).join('') })
      groups.push({ level, id, grouped: requirement || !!scenario, children: [
        h('summary', { key: id, className: focus + ' cursor-pointer rounded py-0.5 hover:bg-accent hover:text-accent-foreground' }, title),
      ] })
      const counts = totals?.groups.get(node.from)
      if (counts) target().push(meter(counts, progress.group, id + '-progress'))
    }
    closeGroups(0)
    return result
  }

  function element(node: SyntaxNode): ReactNode {
    const { from, to, name } = node
    const key = from
    if (name === 'CodeBlock' || name === 'FencedCode') block++
    const current = heading(node)
    if (current) return current.title
    switch (name) {
      case 'Escape': return text(from + 1, to)
      case 'Link':
      case 'Image':
      case 'Autolink': {
        const [open, close] = node.getChildren('LinkMark')
        if (!open || !close || close.to === to && name === 'Link') return text(from, to)
        if (open.to === close.from) return text(from, to)
        const label = inline(node, open.to, close.from)
        const url = name === 'Link' && node.getChild('URL')
        if (url) return h(Reference, { key, url: source.slice(url.from, url.to) }, label)
        return h('span', { key, className: 'underline decoration-dotted' }, label)
      }
      case 'Paragraph': return h('p', { key, className: 'my-1' }, inline(node))
      case 'Emphasis': return h('em', { key }, inline(node))
      case 'StrongEmphasis': return h('strong', { key }, inline(node))
      case 'Strikethrough': return h('del', { key }, inline(node))
      case 'InlineCode': return h('code', { key, className: 'rounded bg-muted px-1' }, inline(node))
      case 'Blockquote': return h('blockquote', { key, className: 'border-s-2 ps-2' }, blocks(node))
      case 'BulletList': return h('ul', { key, className: 'list-disc ps-5' }, blocks(node))
      case 'OrderedList': return h('ol', {
        key, start: parseInt(source.slice(from, to), 10), className: 'list-decimal ps-5',
      }, blocks(node))
      case 'ListItem': return h('li', {
        key, className: isTask(node.getChild('Task')) ? 'list-none' : undefined,
      }, blocks(node))
      case 'Task': return h(isTask(node) ? 'span' : 'p', { key }, inline(node))
      case 'TaskMarker': return h('input', {
        key, type: 'checkbox', disabled: true, checked: source[from + 1] !== ' ',
        'aria-label': source.slice(to, node.parent!.to).trim(),
      })
      case 'FencedCode':
      case 'CodeBlock': return h('pre', {
        key, className: 'my-2 overflow-auto rounded bg-muted p-2 text-xs',
      }, h('code', null, blocks(node)))
      case 'Table': return h('div', { key, className: 'my-2 overflow-auto' },
        h('table', { className: 'w-full border-collapse text-start text-xs' },
          h('thead', null, element(node.firstChild!)),
          h('tbody', null, node.getChildren('TableRow').map(element))))
      case 'TableHeader':
      case 'TableRow': return tableRow(node)
      case 'HorizontalRule': return h('hr', { key })
      case 'HardBreak': return h('br', { key })
      case 'ListMark':
      case 'QuoteMark':
      case 'CodeInfo':
      case 'CodeMark':
      case 'EmphasisMark':
      case 'StrikethroughMark': return null
      default: return text(from, to)
    }
  }

  try {
    const tree = markdown.parse(source)
    return { runs, outline, body: documentBlocks(tree.topNode, tasks ? taskProgress(source, tree) : undefined) }
  } catch {
    runs.length = 0
    return { runs, outline: [], body: h('pre', { className: 'whitespace-pre-wrap' }, text(0, source.length)) }
  }
}

export type DocumentTarget = string | { startLineNumber: number, endLineNumber: number }

function showLines(article: HTMLElement, map: ReturnType<typeof sourceMap>, target: Exclude<DocumentTarget, string>) {
  const { startLineNumber: start, endLineNumber: end } = target
  const range = map.lineRange(start, end)
  if (!range) return false
  let first: { span: HTMLElement, offset: number } | undefined
  for (const span of article.querySelectorAll<HTMLElement>('[data-from]')) {
    const from = Number(span.dataset.from)
    if (from >= range.to) break
    const text = span.textContent ?? ''
    if (from + text.length <= range.from) continue
    const offset = Math.max(0, range.from - from)
    const match = text.slice(offset, range.to - from).search(/\S/)
    if (match < 0) continue
    first ??= { span, offset: offset + match }
    expandParents(span)
  }
  if (!first) return false
  const { span, offset } = first
  // A single text node can contain an entire fenced code block.
  const cursor = article.ownerDocument.createRange()
  cursor.setStart(span.firstChild!, offset)
  cursor.setEnd(span.firstChild!, offset + 1)
  const rect = cursor.getBoundingClientRect?.()
  if (rect?.height) article.scrollTop += rect.top - article.getBoundingClientRect().top - article.clientHeight / 3
  else reveal(span, false)
  return true
}

type Snapshot = {
  source: string, revision: string, tasks?: boolean, path?: string
  review?: Review
  refresh?: ReactNode
  stale?: boolean
  bookmark?: Bookmark
  takeTarget?: () => DocumentTarget | undefined
  openDocument?: (path: string, fragment: string) => boolean
}

function Passage({ source, revision, tasks = false, path, openDocument, takeTarget, bookmark, refresh, review, stale }: Snapshot) {
  const ref = useRef<HTMLElement>(null)
  const map = useMemo(() => sourceMap(source, revision), [source, revision])
  const prefix = useId()
  const { body, outline, runs } = useMemo(() => render(map.text, prefix, tasks), [map, prefix, tasks])
  useReadingPosition(ref, revision, bookmark)
  const find = useDocumentFind(runs, ref)
  const [error, setError] = useState<string>()
  const [selection, setSelection] = useState<ReturnType<typeof locateSelection>>()

  useEffect(() => {
    const article = ref.current!
    const document = article.ownerDocument
    function update() {
      const current = document.getSelection()
      setSelection(current?.rangeCount === 1 ? locateSelection(article, current.getRangeAt(0), map) : undefined)
    }
    document.addEventListener('selectionchange', update)
    return () => document.removeEventListener('selectionchange', update)
  }, [map])

  const feedback = useReview(ref, map, runs, review, selection, stale)

  function jump(index: number) {
    const target = ref.current!.querySelectorAll<HTMLElement>('summary > [id]')[index]
    setError(target ? undefined : labels.missingHeading)
    if (target) reveal(target, true)
  }

  useLayoutEffect(() => {
    const target = takeTarget?.()
    if (typeof target === 'string') jump(headingIndex(outline, target))
    else if (target) setError(showLines(ref.current!, map, target) ? undefined : labels.missingLocation)
  }, [map, outline, takeTarget])

  function follow(url: string) {
    const target = destination(path, url)
    if (!target) return setError(labels.unsupportedLink)
    if (target.path && target.path !== path) {
      setError(openDocument?.(target.path, target.fragment) ? undefined : labels.declined)
    } else if (target.fragment) {
      jump(headingIndex(outline, target.fragment))
    } else {
      setError(undefined)
      ref.current!.scrollTop = 0
      ref.current!.focus()
    }
  }

  function foldAll(open: boolean) {
    ref.current!.querySelectorAll('details').forEach(section => { section.open = open })
  }

  return h('div', { onKeyDown: find.onKeyDown, className: 'flex h-full min-h-0 min-w-0 flex-col gap-1 p-2 text-foreground [overflow-wrap:anywhere]' },
    h('div', {
      role: 'group', 'aria-label': labels.tools,
      className: 'flex flex-wrap items-center gap-1 border-b border-border pb-1.5 text-xs',
    },
      outline.length > 0 && h('select', {
        'aria-label': labels.outline, title: labels.outline, value: '',
        className: field + ' grow basis-32 cursor-pointer',
        onChange: (event: React.ChangeEvent<HTMLSelectElement>) => jump(Number(event.currentTarget.value)),
      }, h('option', { value: '', disabled: true }, labels.outline),
      outline.map(({ id, label, level }, i) => h('option', { key: id, value: i },
        '  '.repeat(level - 1) + labels.section(i + 1, label)))),
      outline.length > 0 && h('div', { className: 'flex rounded-md bg-muted' },
        iconButton(labels.collapse, 'ChevronsUp', () => foldAll(false)),
        iconButton(labels.expand, 'ChevronsDown', () => foldAll(true))),
      refresh, find.controls),
    stale && h('div', { role: 'status', className: 'text-xs text-muted-foreground' }, labels.stale),
    error && h('div', { role: 'status', className: 'text-xs text-muted-foreground' }, error),
    h('article', {
      ref, tabIndex: 0, ...feedback.events, className: focus + ' min-h-0 min-w-0 flex-1 overflow-auto select-text text-sm leading-relaxed',
    }, h(Follow.Provider, { value: follow }, h(Highlights.Provider, { value: find.highlights },
      h(ReviewMarks.Provider, { value: feedback.marks }, body)))),
    feedback.controls,
  )
}

export function Markdown(snapshot: Snapshot) {
  return h(Passage, { ...snapshot, key: snapshot.revision })
}
