import type { locateSelection } from './selection.ts'

export type Passage = NonNullable<ReturnType<typeof locateSelection>>
export type ReviewScope = { threadId: string, environmentId: string, scopeId: string, path: string }
export type Annotation = Readonly<ReviewScope & Passage & { id: string, comment?: string }>

export function annotate(scope: ReviewScope, passage: Passage): Annotation {
  return { ...scope, ...passage, id: crypto.randomUUID() }
}

export function withComment(annotation: Annotation, comment: string): Annotation {
  return { ...annotation, comment: comment.trim() ? comment : undefined }
}
