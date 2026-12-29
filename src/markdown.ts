import { createElement as h, Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { locateSelection, sourceMap } from './selection.ts'
import { messages } from './messages.ts'
import { parser, GFM } from '@lezer/markdown'
import type { SyntaxNode } from '@lezer/common'

const markdown = parser.configure(GFM)

function render(source: string) {
  function text(from: number, to: number) {
    if (from >= to) return null
    return h('span', { key: from, 'data-from': from }, source.slice(from, to))
  }

  // Lezer leaves ordinary inline text in gaps between syntax nodes.
  function inline(node: SyntaxNode, from = node.from, to = node.to) {
    const result: ReactNode[] = []
    let offset = from
    for (let child = node.firstChild; child && child.from < to; child = child.nextSibling) {
      if (child.to <= from) continue
      result.push(text(offset, child.from), element(child))
      offset = child.to
    }
    result.push(text(offset, to))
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

  function element(node: SyntaxNode): ReactNode {
    const { from, to, name } = node
    const key = from
    if (/^(ATX|Setext)Heading[1-6]$/.test(name)) {
      const start = name.startsWith('ATX') ? node.firstChild!.to : from
      const end = node.lastChild?.name === 'HeaderMark' && node.lastChild.from >= start ? node.lastChild.from : to
      const raw = source.slice(start, end)
      return h('h' + name.at(-1), {
        key, className: 'mt-3 mb-1 font-semibold ' + (name.endsWith('1') ? 'text-lg' : 'text-base'),
      }, inline(node, end - raw.trimStart().length, start + raw.trimEnd().length))
    }
    switch (name) {
      case 'Escape': return text(from + 1, to)
      case 'Link':
      case 'Image':
      case 'Autolink': {
        const [open, close] = node.getChildren('LinkMark')
        if (!open || !close || close.to === to && name === 'Link') return text(from, to)
        if (open.to === close.from) return text(from, to)
        return h('span', { key, className: 'underline decoration-dotted' }, inline(node, open.to, close.from))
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
        key, className: node.getChild('Task') ? 'list-none' : undefined,
      }, blocks(node))
      case 'Task': return h('span', { key }, inline(node))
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
    return blocks(markdown.parse(source).topNode)
  } catch {
    return h('pre', { className: 'whitespace-pre-wrap' }, text(0, source.length))
  }
}

const labels = messages().viewer
type Snapshot = { source: string, revision: string }

function Passage({ source, revision }: Snapshot) {
  const ref = useRef<HTMLElement>(null)
  const map = useMemo(() => sourceMap(source, revision), [source, revision])
  const body = useMemo(() => render(map.text), [map])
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

  return h(Fragment, null,
    h('article', { ref, className: 'min-w-0 select-text break-words text-sm leading-relaxed' }, body),
    selection && h('div', {
      role: 'status', className: 'sticky bottom-0 select-none border-t bg-background py-1 text-xs text-muted-foreground',
    }, labels.location(selection.start, selection.end)),
  )
}

export function Markdown(snapshot: Snapshot) {
  return h(Passage, { ...snapshot, key: snapshot.revision })
}
