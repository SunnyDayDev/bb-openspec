export interface DocumentMetadata {
  path: string
  mtimeMs: number
}

export function classify(path: string) {
  const [root, area, ...parts] = path.split('/')
  if (root !== 'openspec') return
  const file = parts.pop()
  if (area === 'specs' && file === 'spec.md') return { kind: 'canonical' } as const
  if (area !== 'changes') return
  const change = parts.shift()
  if (!change) return
  if (!parts.length) {
    for (const kind of ['proposal', 'design', 'tasks'] as const) {
      if (file === kind + '.md') return { kind, change }
    }
  }
  if (parts[0] === 'specs' && file === 'spec.md') return { kind: 'delta', change } as const
}
