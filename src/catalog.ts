import type { TaskCounts } from './task-progress.ts'

export interface DocumentMetadata {
  path: string
  mtimeMs: number | null
  progress?: TaskCounts
}

export function validRelativePath(path: string) {
  return path.split('/').every(part => !!part && part !== '.' && part !== '..' && !/[\\\0]/.test(part))
}

export function classify(path: string) {
  if (!validRelativePath(path)) return
  const segments = path.split('/')
  const [root, area, ...parts] = segments
  if (root !== 'openspec') return
  const file = parts.pop()
  if (area === 'specs' && file === 'spec.md') {
    return { kind: 'canonical', capability: parts.join('/') || file } as const
  }
  if (area !== 'changes') return
  const change = parts.shift()
  if (!change || change === 'archive') return
  if (!parts.length) {
    for (const kind of ['proposal', 'design', 'tasks'] as const) {
      if (file === kind + '.md') return { kind, change }
    }
  }
  if (parts[0] === 'specs' && file === 'spec.md') {
    return { kind: 'delta', change, capability: parts.slice(1).join('/') || file } as const
  }
}

export type CatalogDocument = DocumentMetadata & NonNullable<ReturnType<typeof classify>>

interface ChangeGroup {
  name: string
  mtimeMs: number | null
  progress?: TaskCounts
  artifacts: CatalogDocument[]
  specs: CatalogDocument[]
}

const order = { proposal: 0, design: 1, tasks: 2, delta: 3, canonical: 3 }

export const sortOrders = ['newest', 'oldest', 'name', 'reverseName'] as const
export type SortOrder = typeof sortOrders[number]

const collator = new Intl.Collator('en')

function compare<T extends { mtimeMs: number | null }>(sort: SortOrder, name: (item: T) => string) {
  return (a: T, b: T) => {
    if (sort === 'newest' || sort === 'oldest') {
      if (a.mtimeMs === null && b.mtimeMs !== null) return 1
      if (a.mtimeMs !== null && b.mtimeMs === null) return -1
      const byTime = (a.mtimeMs ?? 0) - (b.mtimeMs ?? 0)
      if (byTime) return sort === 'newest' ? -byTime : byTime
    }
    const byName = collator.compare(name(a), name(b))
    return sort === 'reverseName' ? -byName : byName
  }
}

export function groupCatalog(documents: readonly DocumentMetadata[], sort: SortOrder = 'newest') {
  const groups = new Map<string, ChangeGroup>()
  const specifications: CatalogDocument[] = []
  for (const metadata of documents) {
    const identity = classify(metadata.path)
    if (!identity) continue
    const file = { ...metadata, ...identity }
    if (file.kind === 'canonical') {
      specifications.push(file)
      continue
    }
    const name = file.change
    let group = groups.get(name)
    if (!group) {
      group = { name, mtimeMs: file.mtimeMs, artifacts: [], specs: [] }
      groups.set(name, group)
    }
    if (file.mtimeMs !== null && (group.mtimeMs === null || file.mtimeMs > group.mtimeMs)) {
      group.mtimeMs = file.mtimeMs
    }
    if (file.kind === 'tasks' && file.progress) group.progress = file.progress
    if (file.kind === 'delta') group.specs.push(file)
    else group.artifacts.push(file)
  }
  const byPath = compare<CatalogDocument>(sort, file => file.capability ?? file.path)
  specifications.sort(byPath)
  const changes = [...groups.values()].sort(compare(sort, group => group.name))
  for (const group of changes) {
    group.specs.sort(byPath)
    group.artifacts.sort((a, b) => order[a.kind] - order[b.kind])
  }
  return { changes, specifications }
}

function fold(value: string) {
  return value.normalize().toLowerCase().toUpperCase()
}

export function filterCatalog(view: ReturnType<typeof groupCatalog>, query: string) {
  const needle = fold(query.trim())
  if (!needle) return view
  const matches = (name: string) => fold(name).includes(needle)
  const documentMatches = (file: CatalogDocument) =>
    (file.capability && matches(file.capability)) || matches(file.path.slice(file.path.lastIndexOf('/') + 1))

  const changes = view.changes.flatMap(group => {
    if (matches(group.name)) return [group]
    const artifacts = group.artifacts.filter(documentMatches)
    const specs = group.specs.filter(documentMatches)
    return artifacts.length || specs.length ? [{ ...group, artifacts, specs }] : []
  })
  return { changes, specifications: view.specifications.filter(documentMatches) }
}
