import { classify, type groupCatalog } from './catalog.ts'

export function changeKey(name: string) {
  return 'openspec/changes/' + name
}

function memberKey(path: string) {
  const identity = classify(path)
  if (identity) return identity.kind === 'canonical' ? path : changeKey(identity.change)
}

export class Membership {
  private members = new Set<string>()

  attach(path: string) {
    const key = memberKey(path)
    if (key) this.members.add(key)
  }

  snapshot() {
    return { members: [...this.members] }
  }
}

export function sessionCatalog(all: ReturnType<typeof groupCatalog>, session: ReturnType<Membership['snapshot']>) {
  const members = new Set(session.members)
  return {
    changes: all.changes.filter(change => members.has(changeKey(change.name))),
    specifications: all.specifications.filter(file => members.has(file.path)),
  }
}
