import { createElement as h, Fragment, useMemo, useState, type ChangeEvent, type ReactNode } from 'react'
import { experimental_Icon as Icon } from '@get-bb/plugin-sdk/app'
import { reviewIcon } from './draft-review.ts'
import { filterCatalog, groupCatalog, sortOrders, type CatalogDocument, type DocumentMetadata } from './catalog.ts'
import { changeKey, sessionCatalog, type Membership } from './session.ts'
import type { Navigation } from './navigation.ts'
import { messages } from './messages.ts'

const { catalog: labels, settings, progress } = messages()
const icons = {
  proposal: 'FileText', design: 'Layers', tasks: 'ListTodo', delta: 'FileDiff', canonical: reviewIcon,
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

const line = 'grid grid-cols-[minmax(0,1fr)_auto] items-center'

function documentRow(file: CatalogDocument, open: TreeProps['open'], touched: boolean, action?: ReactNode) {
  const title = file.capability ?? labels[file.kind]
  return h('li', { key: file.path, className: line }, h('button', {
    type: 'button', title, className: control + ' w-full', onClick: () => open(file, title),
  }, icon(icons[file.kind]), rowLabel(title, file.progress && progress.counts(file.progress)),
    touched && ' ', touched && h('span', { className: 'shrink-0 rounded bg-accent px-1 text-accent-foreground' }, labels.touched)),
  action)
}

interface TreeProps {
  documents: DocumentMetadata[]
  open: (file: CatalogDocument, title: string) => void
  session?: ReturnType<Membership['snapshot']>
  toggle: (path: string, action: 'attach' | 'detach') => void
  pending: boolean
  view: Navigation['view']
  choices: Navigation
  update: (next: Navigation) => void
}

export function CatalogTree({ documents, choices, update, open, session, toggle, pending, view: selected }: TreeProps) {
  const members = useMemo(() => new Set(session?.members), [session])

  function attachment(file: CatalogDocument) {
    if (!session || selected !== 'all') return
    const canonical = file.kind === 'canonical'
    const attached = members.has(canonical ? file.path : changeKey(file.change))
    return h('button', {
      type: 'button', className: control + ' w-6 justify-center', disabled: pending,
      'aria-pressed': attached, title: attached ? labels.detach : labels.attach,
      'aria-label': canonical ? labels.includeSpec(file.capability) : labels.includeChange(file.change),
      onClick: () => toggle(file.path, attached ? 'detach' : 'attach'),
    }, icon(attached ? 'Check' : 'Plus'))
  }

  const touched = useMemo(() => new Set(session?.touched), [session])
  const row = (file: CatalogDocument) => documentRow(file, open,
    selected === 'current' && touched.has(file.path), file.kind === 'canonical' && attachment(file))
  const { sort } = choices
  const all = useMemo(() => groupCatalog(documents, sort), [documents, sort])
  const view = useMemo(() => selected === 'current' && session ? sessionCatalog(all, session) : all,
    [all, selected, session])
  const empty = !view.changes.length && !view.specifications.length
  const [query, setQuery] = useState('')
  const { changes, specifications } = useMemo(() => filterCatalog(view, query), [view, query])
  const saved = useMemo(() => new Set(choices.collapsed), [choices.collapsed])
  const [temporary, setTemporary] = useState(new Set<string>())
  const collapsed = query.trim() ? temporary : saved

  if (selected === 'current' && !session) {
    return h('div', { role: 'status', className: 'col-span-full text-xs text-muted-foreground' }, labels.loading)
  }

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

  function group(id: string, title: string, children: () => ReactNode, value?: string, action?: ReactNode) {
    const expanded = !collapsed.has(id)
    return h('li', { key: id, className: line },
      h('button', {
        type: 'button', title, 'aria-expanded': expanded, className: control + ' w-full font-medium',
        onClick() {
          const next = new Set(collapsed)
          if (expanded) next.add(id)
          else next.delete(id)
          setCollapsed(next)
        },
      }, icon(expanded ? 'ChevronDown' : 'ChevronRight'), rowLabel(title, value)),
      action,
      expanded && h('ul', { className: 'col-span-full min-w-0 ms-2 border-s border-border ps-2' }, children()),
    )
  }

  return h(Fragment, null,
    h('button', {
      type: 'button', title: labels.collapse, 'aria-label': labels.collapse,
      className: control + ' col-start-2 row-start-1 justify-self-end',
      onClick: collapseAll, disabled: !changes.length && !specifications.length,
    }, icon('ChevronsUp')),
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
      ? h('div', { role: 'status', className: 'col-span-full text-xs text-muted-foreground' },
          empty ? labels.emptySession : labels.noMatches,
          empty && h('button', {
            type: 'button', className: control + ' underline text-foreground',
            onClick: () => update({ ...choices, view: 'all' }),
          }, labels.browse))
      : h('ul', { className: 'col-span-full min-w-0 text-xs' },
          changes.length > 0 && group('changes', labels.changes, () => changes.map(change =>
            group('change/' + change.name, change.name, () => [
              ...change.artifacts.map(row),
              change.specs.length > 0 && group('specs/' + change.name, labels.specs, () => change.specs.map(row)),
            ], change.progress && progress.percent(change.progress), attachment(change.artifacts[0] ?? change.specs[0])))),
          specifications.length > 0 && group('specifications', labels.specifications, () => specifications.map(row)),
        ),
  )
}
