import { GFM, parser } from '@lezer/markdown'
import type { SyntaxNode, Tree } from '@lezer/common'

export const markdown = parser.configure(GFM)

export interface TaskCounts {
  done: number
  total: number
}

// Lezer also emits Task for later paragraphs within the same list item.
export function isTask(node: SyntaxNode | null) {
  return node?.name === 'Task' && node.prevSibling?.name === 'ListMark'
}

export function taskProgress(source: string, tree: Tree = markdown.parse(source)) {
  const overall = { done: 0, total: 0 }
  const groups = new Map<number, TaskCounts>()
  let group: number | undefined

  tree.iterate({
    enter(node) {
      if (node.name === 'Blockquote') return false
      if (/^(ATX|Setext)Heading[12]$/.test(node.name) && node.node.parent?.name === 'Document') {
        group = node.name.endsWith('2') ? node.from : undefined
      }
      if (node.name !== 'Task' || !isTask(node.node)) return
      const done = source[node.from + 1] === ' ' ? 0 : 1
      overall.total++
      overall.done += done
      if (group !== undefined) {
        const counts = groups.get(group) ?? { done: 0, total: 0 }
        counts.total++
        counts.done += done
        groups.set(group, counts)
      }
    },
  })
  return overall.total ? { overall, groups } : undefined
}
