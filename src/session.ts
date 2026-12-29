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
