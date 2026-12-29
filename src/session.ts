import { classify, type groupCatalog } from './catalog.ts'

export function changeKey(name: string) {
  return 'openspec/changes/' + name
}

function memberKey(path: string) {
  const identity = classify(path)
  if (identity) return identity.kind === 'canonical' ? path : changeKey(identity.change)
}

export class Membership {
  private members = new Map<string, Set<string>>()

  static restore(saved?: ReturnType<Membership['snapshot']>) {
    const session = new Membership()
    if (saved) {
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

  detach(path: string) {
    const key = memberKey(path)
    if (key) this.members.delete(key)
  }

  touch(path: string) {
    this.ensure(path)?.add(path)
  }

  reconcile(documents: { path: string }[]) {
    const paths = new Set(documents.map(file => file.path))
    const keys = new Set(documents.map(file => memberKey(file.path)))
    let changed = false
    for (const [key, touches] of this.members) {
      if (!keys.has(key)) {
        this.members.delete(key)
        changed = true
      }
      for (const path of touches) {
        if (!paths.has(path)) {
          touches.delete(path)
          changed = true
        }
      }
    }
    return changed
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
