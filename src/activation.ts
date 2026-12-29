import { classify } from './catalog.ts'
import { z } from 'zod'

export const activation = z.enum(['absent', 'empty', 'detected', 'unavailable'])

export const catalog = z.union([
  z.literal('unavailable'),
  z.strictObject({
    partial: z.boolean(),
    documents: z.array(z.strictObject({ path: z.string().refine(path => !!classify(path)), mtimeMs: z.number().nullable() })),
  }),
])

const input = z.strictObject({ threadId: z.string().min(1), environmentId: z.string().min(1) })

export const queries = {
  activation: { input, output: activation },
  catalog: { input, output: catalog },
}
