import { classify } from './catalog.ts'
import type { locateSelection } from './selection.ts'

export type Passage = NonNullable<ReturnType<typeof locateSelection>>
export type ReviewScope = { threadId: string, environmentId: string, scopeId: string, path: string }
export type Annotation = Readonly<ReviewScope & Passage & {
  id: string, comment?: string, unique?: true, fileId?: string
  outdated?: true
  movedTo?: string
  current?: Pick<Passage, 'start' | 'end'> & { path: string }
}>

export function reviewPath(note: Annotation) {
  return note.current?.path ?? note.movedTo ?? note.path
}

export function annotate(scope: ReviewScope, passage: Passage): Annotation | undefined {
  const { threadId, environmentId, scopeId, path } = scope
  if (!threadId || !environmentId || !scopeId || !classify(path) || !passage.revision ||
      !passage.quote.trim() || passage.start.offset >= passage.end.offset) return
  return { threadId, environmentId, scopeId, path, ...passage, id: crypto.randomUUID() }
}

export function withComment(annotation: Annotation, comment: string): Annotation {
  return { ...annotation, comment: comment.trim() ? comment : undefined }
}
