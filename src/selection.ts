// Markdown parses LF. Keep both line starts to recover original UTF-16 offsets.
export function sourceMap(source: string, revision: string) {
  const starts = [0]
  const original = [0]
  const text = source.replace(/\r\n?|\n/g, (breakText, index: number) => {
    const last = starts.length - 1
    starts.push(starts[last] + index - original[last] + 1)
    original.push(index + breakText.length)
    return '\n'
  })

  function point(offset: number) {
    let low = 0
    let high = starts.length
    while (low + 1 < high) {
      const mid = Math.floor((low + high) / 2)
      if (starts[mid] <= offset) low = mid
      else high = mid
    }
    const distance = offset - starts[low]
    return { line: low + 1, column: distance + 1, offset: original[low] + distance }
  }
  function normalized({ line, column }: ReturnType<typeof point>) {
    return starts[line - 1] + column - 1
  }
  function lineRange(start: number, end: number) {
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || start > end || end > starts.length) return
    return { from: starts[start - 1], to: starts[end] ?? text.length }
  }
  return { text, revision, point, normalized, lineRange }
}

function sectionAt(article: HTMLElement, start: Node) {
  let section: string | null = null
  for (const heading of Array.from(article.querySelectorAll('h1,h2,h3,h4,h5,h6'))) {
    if (heading.compareDocumentPosition(start) & heading.DOCUMENT_POSITION_PRECEDING) break
    section = heading.textContent
  }
  return section
}

function* selectedText(range: Range) {
  const root = range.commonAncestorContainer
  if (root.nodeType === root.TEXT_NODE) {
    yield root
    return
  }
  const filter = root.ownerDocument!.defaultView!.NodeFilter
  const walker = root.ownerDocument!.createTreeWalker(root, filter.SHOW_ELEMENT | filter.SHOW_TEXT, {
    acceptNode(node) {
      if (!range.intersectsNode(node)) return filter.FILTER_REJECT
      return node.nodeType === node.TEXT_NODE ? filter.FILTER_ACCEPT : filter.FILTER_SKIP
    },
  })
  for (let node = walker.nextNode(); node; node = walker.nextNode()) yield node
}

export function locateSelection(article: HTMLElement, range: Range, map: ReturnType<typeof sourceMap>) {
  if (range.collapsed || !article.contains(range.commonAncestorContainer)) return
  let previousCell: HTMLTableCellElement | null = null
  let first: Node | undefined
  let start = 0
  let end = 0
  let quote = ''
  let gap = false
  let segment = 0
  const visible: { start: number, end: number }[] = []
  for (const node of selectedText(range)) {
    if (node.parentElement?.role === 'meter') continue
    if (node.parentElement?.closest('details:not([open]) > :not(summary)')) {
      gap = !!first
      continue
    }
    const value = node.textContent!
    const left = node === range.startContainer ? range.startOffset : 0
    const right = node === range.endContainer ? range.endOffset : value.length
    if (left === right) continue
    const offset = Number(node.parentElement?.dataset.from)
    if (!Number.isSafeInteger(offset) || offset < end || node.parentElement?.childNodes.length !== 1 ||
        !map.text.startsWith(value, offset)) return
    const from = offset + left
    if (gap) {
      visible.push({ start: segment, end })
      segment = from
      gap = false
    }
    const cell = node.parentElement.closest<HTMLTableCellElement>('th,td')
    if (!first) {
      first = node
      segment = start = from
    } else if (map.text.slice(end, from).includes('\n')) quote += '\n'
    else if (cell && previousCell && cell !== previousCell) {
      quote += '\t'.repeat(cell.cellIndex - previousCell.cellIndex)
    }
    previousCell = cell
    quote += value.slice(left, right)
    end = offset + right
  }
  if (!first) return
  return {
    ...(visible.length ? { visible: [...visible, { start: segment, end }] } : {}),
    quote, section: sectionAt(article, first), revision: map.revision,
    start: map.point(start), end: map.point(end),
  }
}
