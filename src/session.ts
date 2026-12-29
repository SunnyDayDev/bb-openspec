import { classify, type groupCatalog } from './catalog.ts'

export class Membership {
  private members = new Set<string>()

  attach(path: string) {
    if (classify(path)?.kind === 'canonical') this.members.add(path)
  }

  snapshot() {
    return { members: [...this.members] }
  }
}

export function sessionCatalog(all: ReturnType<typeof groupCatalog>, session: ReturnType<Membership['snapshot']>) {
  const members = new Set(session.members)
  return {
    changes: [],
    specifications: all.specifications.filter(file => members.has(file.path)),
  }
}
