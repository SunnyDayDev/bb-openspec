import type { DocumentMetadata } from './catalog.ts'

export type HostDocument = DocumentMetadata & { fileId?: string, changeId?: string }

type Inventory = { documents: HostDocument[], partial: boolean }
type Scan = (paths?: string[]) => Promise<Inventory | 'unavailable'>

function hasParent(path: string, paths: Set<string>) {
  for (let i = path.indexOf('/'); i >= 0; i = path.indexOf('/', i + 1)) {
    if (paths.has(path.slice(0, i))) return true
  }
  return false
}

// Only an event-driven read with a complete baseline can use a patch.
// Entry, explicit refresh and lost events all go through full discovery.
export class CatalogCache {
  private base?: { scopeId: string, documents: HostDocument[] }
  private dirty = new Set<string>()
  private generation = 0

  invalidate(paths?: string[]) {
    if (paths && !paths.includes('openspec') && paths.length + this.dirty.size <= 1024) {
      for (const path of paths) this.dirty.add(path)
    } else {
      this.generation++
      this.base = undefined
      this.dirty.clear()
    }
  }

  async read(scopeId: string, scan: Scan) {
    const generation = ++this.generation
    const base = this.base
    this.base = undefined
    const dirty = this.dirty
    this.dirty = new Set()
    const paths = base?.scopeId === scopeId && dirty.size
      ? [...dirty].filter(path => !hasParent(path, dirty)) : undefined
    const result = await scan(paths)
    if (result === 'unavailable') return result
    if (base && paths) {
      const kept = base.documents.filter(file => !dirty.has(file.path) && !hasParent(file.path, dirty))
      result.documents = kept.concat(result.documents)
    }
    if (generation === this.generation && !result.partial) {
      this.base = { scopeId, documents: result.documents }
    }
    return result
  }
}
