import { navigation } from './navigation.ts'
import { classify } from './catalog.ts'
import { z } from 'zod'

export const activation = z.enum(['absent', 'empty', 'detected', 'unavailable'])

export const documentPath = z.string().refine(path => !!classify(path))
const progress = z.strictObject({
  done: z.int().nonnegative(), total: z.int().positive(),
}).refine(value => value.done <= value.total)
const digest = z.string().regex(/^[a-f0-9]{64}$/)
const file = z.strictObject({
  path: documentPath, mtimeMs: z.number().nullable(), progress: progress.optional(),
})
const validProgress = (value: z.infer<typeof file>) => !value.progress || classify(value.path)?.kind === 'tasks'
const inventory = z.strictObject({
  partial: z.boolean(), documents: z.array(file.refine(validProgress)),
})
const unavailable = z.literal('unavailable')
export const catalog = z.union([unavailable, inventory.extend({
  documents: z.array(file.extend({ fileId: digest.optional(), changeId: digest.optional() }).refine(validProgress)),
})])
const scopeId = digest
export const documentResult = z.union([unavailable, z.enum(['missing', 'temporary']), z.strictObject({ source: z.string(), revision: digest, fileId: digest.optional() })])

const input = z.strictObject({ threadId: z.string().min(1), environmentId: z.string().min(1) })

export const documentParams = z.strictObject({ scopeId, path: documentPath })

export type Scope = z.infer<typeof input>

export type DocumentInput = Scope & z.infer<typeof documentParams>

export function readTag(method: string, scope: Scope | DocumentInput) {
  const identity = 'path' in scope ? [scope.scopeId, scope.path] : []
  return JSON.stringify([method, scope.threadId, scope.environmentId, ...identity])
}

export const membership = z.strictObject({
  members: z.array(z.string()), touched: z.array(documentPath),
})

export const queries = {
  resolveFile: {
    input: input.extend({
      path: documentPath, projectId: z.string().min(1).optional(), hostId: z.string().min(1).optional(),
    }),
    output: z.union([unavailable, scopeId]),
  },
  document: {
    input: input.extend(documentParams.shape), output: documentResult,
    tags: (scope: DocumentInput) => [readTag('document', scope)],
  },
  activation: { input, output: activation, tags: (scope: Scope) => [readTag('activation', scope)] },
  catalog: {
    tags: (scope: Scope) => [readTag('catalog', scope)],
    input,
    output: z.union([unavailable, inventory.extend({
      scopeId, navigation, storageError: z.boolean(), sessionError: z.literal(true).optional(),
      settingsUnavailable: z.literal(true).optional(),
    })]),
  },
  session: {
    input: input.extend({ scopeId }),
    output: z.union([unavailable, membership.extend({
      historyUnavailable: z.literal(true).optional(), trackingDisabled: z.literal(true).optional(),
      settingsUnavailable: z.literal(true).optional(),
    })]),
    tags: ({ scopeId }: { scopeId: string }) => ['session/' + scopeId],
  },
  clearSession: {
    input: input.extend({ scopeId }),
    output: z.enum(['saved', 'unavailable']),
  },
  updateSession: {
    input: input.extend({ ...documentParams.shape, action: z.enum(['attach', 'detach', 'review']) }),
    output: z.enum(['saved', 'unavailable']),
  },
  saveNavigation: {
    input: input.extend({ scopeId, navigation }),
    output: z.enum(['saved', 'unavailable']),
  },
}
