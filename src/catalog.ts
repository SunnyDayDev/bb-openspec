export interface DocumentMetadata {
  path: string
  mtimeMs: number
}

export function classify(path: string) {
  const segments = path.split('/')
  if (segments.some(part => !part || part === '.' || part === '..' || /[\\\0]/.test(part))) return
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
  mtimeMs: number
  artifacts: CatalogDocument[]
  specs: CatalogDocument[]
}

const order = { proposal: 0, design: 1, tasks: 2, delta: 3, canonical: 3 }

export function groupCatalog(documents: readonly DocumentMetadata[]) {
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
    group.mtimeMs = Math.max(group.mtimeMs, file.mtimeMs)
    if (file.kind === 'delta') group.specs.push(file)
    else group.artifacts.push(file)
  }
  const byPath = (a: CatalogDocument, b: CatalogDocument) => a.path.localeCompare(b.path, 'en')
  specifications.sort(byPath)
  const changes = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'))
  for (const group of changes) {
    group.specs.sort(byPath)
    group.artifacts.sort((a, b) => order[a.kind] - order[b.kind])
  }
  return { changes, specifications }
}
