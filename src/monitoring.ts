import { classify } from './catalog.ts'

// Directory notifications can stand for a whole subtree after a rename.
export function catalogHint(path: string) {
  const parts = path.split('/')
  if (parts.some(part => !part || part === '.' || part === '..' || /[\\\0]/.test(part))) return false
  const [base, area, change, branch] = parts
  if (base !== 'openspec') return false
  if (!area || area === 'specs') return true
  return area === 'changes' && change !== 'archive' &&
    (!branch || branch === 'specs' || !!classify(path))
}

export function relevant(path: string) {
  return catalogHint(path) || path === 'openspec/config.yaml' || path === 'openspec/config.yml'
}
