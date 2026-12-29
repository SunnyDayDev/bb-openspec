import { classify, type groupCatalog } from './catalog.ts'

export function changeKey(name: string) {
  return 'openspec/changes/' + name
}

function memberKey(path: string) {
  const identity = classify(path)
  if (identity) return identity.kind === 'canonical' ? path : changeKey(identity.change)
}

type Located = { path: string, fileId?: string, changeId?: string }
type Identities = Record<string, string>

export class Membership {
  private identities: Identities = {}
  private members = new Map<string, Set<string>>()

  static restore(saved?: ReturnType<Membership['snapshot']> & { identities?: Identities }) {
    const session = new Membership()
    if (saved) {
      session.identities = { ...saved.identities }
      for (const key of saved.members) {
        if (memberKey(key) !== key && memberKey(key + '/design.md') !== key) throw new Error()
        session.members.set(key, new Set())
      }
      for (const path of saved.touched) {
        const key = memberKey(path)
        if (!key || !session.members.has(key)) throw new Error()
        session.touch(path)
      }
    }
    return session
  }

  private ensure(path: string) {
    const key = memberKey(path)
    if (!key) return
    if (!this.members.has(key)) this.members.set(key, new Set())
    return this.members.get(key)
  }

  attach(path: string) {
    this.ensure(path)
  }

  clear() {
    this.members.clear()
    this.identities = {}
  }

  detach(path: string) {
    const key = memberKey(path)
    if (key) this.members.delete(key)
  }

  touch(path: string) {
    this.ensure(path)?.add(path)
  }

  remember(documents: Located[]) {
    for (const { path, fileId, changeId } of documents) {
      const key = memberKey(path)
      if (!key || !this.members.has(key)) continue
      if (changeId) this.identities[key] = changeId
      if (fileId) this.identities[path] = fileId
    }
  }

  persisted() {
    const snapshot = this.snapshot()
    const identities: Identities = {}
    for (const key of [...snapshot.members, ...snapshot.touched]) {
      if (this.identities[key]) identities[key] = this.identities[key]
    }
    return { ...snapshot, identities }
  }

  reconcile(documents: Located[]) {
    const before = this.persisted()
    const paths = new Set<string>()
    const destinations = new Map<string, string | undefined>()
    function index(path: string, id?: string) {
      paths.add(path)
      if (!id) return
      const ambiguous = destinations.has(id) && destinations.get(id) !== path
      destinations.set(id, ambiguous ? undefined : path)
    }
    for (const { path, fileId, changeId } of documents) {
      index(path, fileId)
      const key = memberKey(path)
      if (key && key !== path) index(key, changeId)
    }

    const resolve = (path: string) => destinations.get(this.identities[path]) ?? (paths.has(path) ? path : undefined)
    const next = new Map<string, Set<string>>()
    for (const [key, touches] of this.members) {
      const target = resolve(key)
      if (!target || classify(key)?.kind !== classify(target)?.kind) continue
      const kept = next.get(target) ?? new Set<string>()
      for (const path of touches) {
        const moved = resolve(path)
        if (moved && memberKey(moved) === target && classify(moved)?.kind === classify(path)?.kind) kept.add(moved)
      }
      next.set(target, kept)
    }
    this.members = next
    this.identities = {}
    this.remember(documents)
    return JSON.stringify(before) !== JSON.stringify(this.persisted())
  }

  snapshot() {
    return {
      members: [...this.members.keys()],
      touched: [...this.members.values()].flatMap(paths => [...paths]),
    }
  }
}

export function sessionCatalog(all: ReturnType<typeof groupCatalog>, session: ReturnType<Membership['snapshot']>) {
  const members = new Set(session.members)
  return {
    changes: all.changes.filter(change => members.has(changeKey(change.name))),
    specifications: all.specifications.filter(file => members.has(file.path)),
  }
}
