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
  if (area === 'specs' && file === 'spec.md') return { kind: 'canonical' } as const
  if (area !== 'changes') return
  const change = parts.shift()
  if (!change || change === 'archive') return
  if (!parts.length) {
    for (const kind of ['proposal', 'design', 'tasks'] as const) {
      if (file === kind + '.md') return { kind, change }
    }
  }
  if (parts[0] === 'specs' && file === 'spec.md') return { kind: 'delta', change } as const
}
