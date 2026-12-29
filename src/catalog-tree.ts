import { createElement as h, Fragment, useMemo, useState, type ChangeEvent, type ReactNode } from 'react'
import { experimental_Icon as Icon } from '@get-bb/plugin-sdk/app'
import { filterCatalog, groupCatalog, sortOrders, type CatalogDocument, type DocumentMetadata } from './catalog.ts'
import type { Navigation } from './navigation.ts'
import { messages } from './messages.ts'

const { catalog: labels, settings, progress } = messages()
const icons = {
  proposal: 'FileText', design: 'Compass', tasks: 'ListChecks', delta: 'FileDiff', canonical: 'BookOpen',
}
const control = 'flex min-h-6 items-center gap-1 rounded px-1 hover:bg-accent focus-visible:outline focus-visible:outline-2'

function icon(name: string) {
  return h(Icon, { name, 'aria-hidden': true, className: 'size-3.5 shrink-0 text-muted-foreground' })
}

function rowLabel(title: string, value?: string) {
  return h(Fragment, null,
    h('bdi', { className: 'truncate' }, title),
    value && ' ',
    value && h('span', { className: 'ms-auto shrink-0 tabular-nums text-muted-foreground' }, value),
  )
}

function documentRow(file: CatalogDocument, open: TreeProps['open']) {
  const title = file.capability ?? labels[file.kind]
  return h('li', { key: file.path }, h('button', {
    type: 'button', title, className: control + ' w-full', onClick: () => open(file, title),
  }, icon(icons[file.kind]), rowLabel(title, file.progress && progress.counts(file.progress))))
}

interface TreeProps {
  documents: DocumentMetadata[]
  open: (file: CatalogDocument, title: string) => void
  choices: Navigation
  update: (next: Navigation) => void
}

export function CatalogTree({ documents, choices, update, open }: TreeProps) {
  const row = (file: CatalogDocument) => documentRow(file, open)
  const { sort } = choices
  const view = useMemo(() => groupCatalog(documents, sort), [documents, sort])
  const [query, setQuery] = useState('')
  const { changes, specifications } = useMemo(() => filterCatalog(view, query), [view, query])
  const saved = useMemo(() => new Set(choices.collapsed), [choices.collapsed])
  const [temporary, setTemporary] = useState(new Set<string>())
  const collapsed = query.trim() ? temporary : saved

  function setCollapsed(next: Set<string>) {
    if (query.trim()) setTemporary(next)
    else update({ ...choices, collapsed: [...next] })
  }

  function collapseAll() {
    const next = new Set<string>()
    if (changes.length) next.add('changes')
    if (specifications.length) next.add('specifications')
    for (const change of changes) {
      next.add('change/' + change.name)
      if (change.specs.length) next.add('specs/' + change.name)
    }
    setCollapsed(next)
  }

  function group(id: string, title: string, children: () => ReactNode, value?: string) {
    const expanded = !collapsed.has(id)
    return h('li', { key: id },
      h('button', {
        type: 'button', title, 'aria-expanded': expanded, className: control + ' w-full font-medium',
        onClick() {
          const next = new Set(collapsed)
          if (expanded) next.add(id)
          else next.delete(id)
          setCollapsed(next)
        },
      }, icon(expanded ? 'ChevronDown' : 'ChevronRight'), rowLabel(title, value)),
      expanded && h('ul', { className: 'ms-2 border-s border-border ps-2' }, children()),
    )
  }

  return h(Fragment, null,
    h('button', {
      type: 'button', title: labels.collapse, 'aria-label': labels.collapse,
      className: control + ' col-start-2 row-start-1 justify-self-end',
      onClick: collapseAll, disabled: !changes.length && !specifications.length,
    }, icon('ChevronsDownUp')),
    h('div', { className: 'col-span-full flex flex-wrap gap-1 text-xs' },
      h('input', {
        type: 'search', 'aria-label': labels.search, placeholder: labels.search, value: query,
        className: 'min-h-6 min-w-0 flex-1 basis-24 rounded border border-border bg-background px-1.5',
        onInput(event) {
          setQuery(event.currentTarget.value)
          setTemporary(new Set())
        },
      }),
      h('select', {
        'aria-label': labels.sort, title: labels.sort, value: sort,
        className: control + ' min-w-0 border border-border bg-background',
        onChange(event: ChangeEvent<HTMLSelectElement>) {
          const order = sortOrders.find(value => value === event.currentTarget.value)
          if (order) update({ ...choices, sort: order })
        },
      }, sortOrders.map(value => h('option', { key: value, value }, settings.sorts[value]))),
    ),
    !changes.length && !specifications.length
      ? h('div', { role: 'status', className: 'col-span-full text-xs text-muted-foreground' }, labels.noMatches)
      : h('ul', { className: 'col-span-full min-w-0 text-xs' },
          changes.length > 0 && group('changes', labels.changes, () => changes.map(change =>
            group('change/' + change.name, change.name, () => [
              ...change.artifacts.map(row),
              change.specs.length > 0 && group('specs/' + change.name, labels.specs, () => change.specs.map(row)),
            ], change.progress && progress.percent(change.progress)))),
          specifications.length > 0 && group('specifications', labels.specifications, () => specifications.map(row)),
        ),
  )
}
