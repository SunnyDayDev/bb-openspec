export interface WorkspaceScope {
  threadId: string
  environmentId: string
  hostId: string
  root: string
}

export function stateKey(kind: 'draft' | 'navigation' | 'membership', scope: WorkspaceScope) {
  const { threadId, environmentId, hostId, root } = scope
  const parts = [kind, threadId, environmentId, hostId, root]
  if (parts.some(value => typeof value !== 'string' || !value.trim())) return null
  return JSON.stringify(parts)
}
